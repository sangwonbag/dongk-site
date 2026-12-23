import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, basename, extname } from 'node:path';
import { buildRubberScenes } from './rubberScenes.mjs';
import { localPath } from './decoGrids.mjs';
import { isSingleSwatch } from './galleryAudit.mjs';

// Resolve alternate catalog records (e.g. gp641_1.jpg, GP641_사무실.jpg)
// only against the same product code in the same brand and line directory.
export function carpetSwatch(path, originals) {
  if (!['카페트타일','러버타일'].some(category => path.startsWith(`/images/Thumbnail_Image/materials/${category}/`))) return;
  const key = path.normalize('NFC').toLowerCase();
  return originals.get(key) || originals.get(key.replace(/_(?:사무실|시공예시|[12])(?=\.[^.]+$)/,''));
}

export async function renderCarpet(input, roll, includeCross = true) {
  const source = sharp(input).rotate().flatten({background:'#fff'});
  const {data,info} = await (roll
    ? source.resize(500,500,{fit:'inside',withoutEnlargement:true})
    : source.resize(480,480,{fit:'cover',position:'centre',withoutEnlargement:true}))
    .png().toBuffer({resolveWithObject:true});
  const w = info.width, h = info.height;
  const side = Math.min(w,h);
  const tile = roll || w === h ? data : await sharp(data).extract({
    left:Math.floor((w-side)/2), top:Math.floor((h-side)/2), width:side, height:side
  }).png().toBuffer();
  const gap = roll ? 0 : 1;
  const x = (roll ? w : side) + gap, y = (roll ? h : side) + gap;
  const compose = alternate => sharp({create:{width:x*2-gap,height:y*2-gap,channels:3,background:'#bababa'}})
    .composite([{input:tile,left:0,top:0},{input:alternate,left:x,top:0},
      {input:alternate,left:0,top:y},{input:tile,left:x,top:y}])
    .webp({quality:83,effort:3}).toBuffer();
  const grid = await compose(tile);
  if (roll) return {repeat:grid};
  if (!includeCross) return {grid};
  return {grid, cross:await compose(await sharp(tile).rotate(90).png().toBuffer())};
}

export async function buildCarpetGrids(root,files,products,{rubberScenes=false}={}) {
  const originals = new Map();
  for (const {local} of files) {
    if ((local.includes('/카페트타일/') || local.includes('/러버타일/')) && isSingleSwatch(local)) {
      originals.set(local.normalize('NFC').toLowerCase(),local);
    }
  }
  const images=join(root,'public','images');
  for (const dir of ['carpet-grids','rubber-grids']) await mkdir(join(images,dir),{recursive:true});
  const cache=new Map(), index=Object.create(null);
  async function generate(path) {
    const dir = path.includes('/러버타일/') ? 'rubber-grids' : 'carpet-grids';
    const roll = dir === 'carpet-grids' && path.includes('/롤 카페트/');
    const buffers=await renderCarpet(join(root,'public',path),roll,dir === 'carpet-grids');
    const entry={};
    for(const [type,bytes] of Object.entries(buffers)) {
      const hash=createHash('sha256').update(bytes).digest('hex').slice(0,24);
      const suffix={grid:'2x2',cross:'90cross',repeat:'repeat'}[type];
      const name=hash+'_'+suffix+'.webp';
      await writeFile(join(images,dir,name),bytes);
      entry[type]='/images/'+dir+'/'+name;
    }
    if (rubberScenes && dir === 'rubber-grids') {
      const code=basename(path,extname(path));
      entry.scenes=await buildRubberScenes(root,join(root,'public',path),code);
    }
    return entry;
  }
  const rows=products.filter(p=>p.category==='카페트타일' || p.category==='러버타일');
  const live={tiles:0,rolls:0,rubber:0,failed:0};
  let next=0;
  async function worker() {
    while(next<rows.length) {
      const product=rows[next++];
      const source=localPath(product.image || product.thumbnail);
      const path=carpetSwatch(source,originals);
      try {
        if(!path) throw Error('No matching material swatch');
        if(!cache.has(path)) cache.set(path,generate(path));
        const entry=await cache.get(path);
        index[path]=index[source]=entry;
        if(product.id) index['slug:'+product.id]=entry;
        if(product.live) live[product.category==='러버타일'?'rubber':entry.repeat?'rolls':'tiles']++;
      } catch(error) {
        if(product.live) live.failed++;
        console.warn('Material preview unavailable',product.id,error.message);
      }
    }
  }
  await Promise.all(Array.from({length:4},worker));
  console.log('Carpet and rubber grid audit', JSON.stringify({live,originals:cache.size}));
  return index;
}
