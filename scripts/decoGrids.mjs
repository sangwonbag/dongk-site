import { decoWood } from './decoWood.mjs';
import { renderPlanks } from './plankPreview.mjs';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';

export function localPath(url) {
  if (!url || !url.startsWith('/images/')) return '';
  try {
    const path = decodeURIComponent(url.split(/[?#]/)[0]).normalize('NFC');
    return path.includes('..') || path.includes('\\') ? '' : path;
  } catch { return ''; }
}

function layoutKey(path) {
  const parts = path.split('/');
  if (parts[4] !== '데코타일') return '';
  const stem = parts.at(-1).replace(/\.[^.]+$/, '').replace(/\s/g, '').toUpperCase();
  return parts[5] + '/' + stem.replace(/_(2X2|확장|[01])$/, '');
}

export function existingLayouts(files) {
  const map = new Map();
  for (const {local} of files) {
    const key = layoutKey(local);
    if (key && /(?:_2x2|_확장|\/OA\d+_1)\./i.test(local)) map.set(key, local);
  }
  return map;
}

// Reviewed catalog thumbnails include schematics and pre-composed layouts.
export function sourceKind(path) {
  if (path.startsWith('/images/catalog-20261221/')) {
    if (/\/(LGC500|LGM500[EG]?|LGM600H)\.webp$/i.test(path)) return 'diagram';
    if (/\/(B0\d{3}[A-Z]|OAP\d{4})\.webp$/i.test(path)) return 'embedded';
    if (/\/B5\d{3}B\.webp$/i.test(path)) return 'brick';
  }
  if (path.includes('/yuseong-fineo-unique/thumbnail/')) {
    if (/\/FSU\d{4}\.jpg$/i.test(path)) return 'embedded';
    if (/\/(FWU|FHW)\d{4}\.jpg$/i.test(path)) return 'sixRows';
  }
  if (path.includes('/데코타일/대진/')) {
    if (/\/DW\d+R?\.webp$/i.test(path)) return 'brick';
    if (/\/(HOUR0038|DM6711|DT6682|DT6601|DC6623|DB90[123]|DM906|DT913|DT741|DT750|DT790|DOT822[01]|DG603|DS815|DC1540|DC1519|DOA9144|DOA915[34]|DOA9134)\.webp$/i.test(path)) return 'embedded';
  }
  if (/\/LX하우스\/HOT 00(6[5-9]|7[0-3]) /i.test(path)) return 'thirds';
  return 'single';
}

export async function renderGrid(input, kind='single') {
  // Extract one complete plank or tile, staying inside the printed joints.
  const crop = {brick:[0,0,0.5,0.5], sixRows:[0,0,0.617,1/6], thirds:[1/3,1/3,1/3,1/3]}[kind];
  if (crop) {
    const {width:w,height:h} = await sharp(input).metadata();
    const [x,y,width,height] = crop;
    input = await sharp(input).extract({
      left:Math.round(w*x)+2, top:Math.round(h*y)+2,
      width:Math.floor(w*width)-4, height:Math.floor(h*height)-4
    }).png().toBuffer();
  }
  const { data, info } = await sharp(input).rotate()
    .resize(720, 720, { fit:'inside', withoutEnlargement:true })
    .flatten({background:'#fff'}).toColourspace('srgb').removeAlpha()
    .raw().toBuffer({resolveWithObject:true});
  const {width:w, height:h, channels} = info;
  const width = 2*w + 1, height = 2*h + 1;
  const pixels = Buffer.alloc(width * height * channels, 186);
  for (let y=0; y<h; y++) {
    const row = data.subarray(y*w*channels, (y+1)*w*channels);
    for (const top of [0,h+1]) {
      const offset = (top+y)*width*channels;
      row.copy(pixels, offset);
      row.copy(pixels, offset+(w+1)*channels);
    }
  }
  return sharp(pixels, {raw:{width,height,channels}}).webp({quality:91, effort:3}).toBuffer();
}

export async function buildGrids(root, files, products) {
  const layouts = existingLayouts(files);
  const output = join(root,'public','images','deco-grids');
  await mkdir(output,{recursive:true});
  const index = Object.create(null), cache = new Map();
  let existing = 0, generated = 0, failed = 0;
  const live = {total:0,wood:0,existing:0,embedded:0,diagram:0,generated:0,failed:0};
  const tiles = products.filter(p=>p.category==='데코타일');
  async function make(source,wood) {
    const file = resolve(root,'public','.' + source);
    if (!file.startsWith(resolve(root,'public','images') + sep)) throw Error('Invalid source');
    const input = await readFile(file).catch(err=>{
      if (err.code!=='ENOENT') throw err;
      return readFile(file.replace(/ +(?=\.[^.]+$)/,''));
    });
    const bytes = wood ? await renderPlanks(input,wood) : await renderGrid(input, sourceKind(source));
    const name = createHash('sha256').update(bytes).digest('hex').slice(0,24) + (wood ? '_plank.webp' : '_2x2.webp');
    await writeFile(join(output,name),bytes);
    return '/images/deco-grids/' + name;
  }
  let next = 0;
  async function worker() {
    while (next<tiles.length) {
      const product = tiles[next++];
      const source = localPath(product.image || product.thumbnail);
      if(product.live) live.total++;
      try {
        if (!source) throw Error('No local image');
        const kind = sourceKind(source);
        if (kind === 'diagram' || kind === 'embedded') {
          if (kind === 'embedded') index['embedded:' + source] = true;
          if (product.live) live[kind]++;
          continue;
        }
        const wood = decoWood(source);
        const layout = !wood && layouts.get(layoutKey(source));
        if (!layout && !cache.has(source)) cache.set(source, make(source,wood));
        const url = layout || await cache.get(source);
        index[source] = url;
        if (product.id) index['slug:'+product.id] = url;
        if (layout) existing++; else generated++;
        if(product.live && wood) live.wood++;
        if(product.live) live[layout?'existing':'generated']++;
      } catch(err) {
        failed++;
        if(product.live) live.failed++;
        console.warn('Tile grid unavailable', product.id, err.message);
      }
    }
  }
  await Promise.all(Array.from({length:4},worker));
  console.log('Deco grid audit', JSON.stringify({live,existing,generated,failed,uniqueOutputs:new Set(Object.values(index)).size}));
  return index;
}

export async function catalogTiles() {
  const {materials} = await import('../src/data/materials.db.js');
  const env = process.env;
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const apiKey = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if(!url || !apiKey || (env.SEO_CATALOG_MODE && env.SEO_CATALOG_MODE !== 'live')) return materials;
  const {fetchSeoDatabaseRows} = await import('./lib/seoCatalog.mjs');
  const rows = await fetchSeoDatabaseRows({url,apiKey});
  const live = rows.filter(p=>p.is_active && ['데코타일','카페트타일','러버타일','마루'].includes(p.categories?.name))
    .map(p=>({category:p.categories.name,image:p.image_url,id:p.slug||p.id,live:true,
      name:p.name,brand:p.brands?.name||p.brand,code:p.product_code||p.code,
      thickness:p.thickness,size:p.size_text,unit:p.unit}));
  return [...materials,...live];
}
