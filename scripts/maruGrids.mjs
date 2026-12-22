import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localPath, renderGrid } from './decoGrids.mjs';

// 이건마루 종합 카탈로그 igun-collection-2bbe70be.pdf, PDF pp. 8–11.
// Match the illustrated joints, not a mandatory installation specification.
export function maruLayout(path) {
  if (!path.includes('/마루/이건/')) return 'repeat';
  if (path.includes('/그린 스퀘어 597/')) return 'square';
  if (/\/(그린 스퀘어|세라 플렉스) 395\//.test(path)) return 'stone';
  if (/\/(라르고솔래|포레스타 G|포레스타|세라블랜딩|세라베이직|세라 플렉스 165|그린 (125|165|190|230))\//.test(path) || path.includes('/세라/세라/')) return 'plank';
  return 'repeat';
}

export async function renderMaru(input, layout) {
  if (layout === 'repeat' || layout === 'square') return renderGrid(input);
  const meta = await sharp(input).metadata();
  const stone = layout === 'stone';
  // Align the entire swatch to the long edge once. Never turn alternate boards.
  const board = await sharp(input).rotate(meta.height >= meta.width ? 90 : 0)
    .resize({width:480,height:stone ? 237 : 60,fit:'cover',position:'centre'})
    .flatten({background:'#fff'}).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const shifts = stone ? [0.5,0,0.5] : [0.5,0.75,0,0.25,0.5,0.75];
  const h = stone ? 237 : 60, w = 480, width = 2*w, height = shifts.length*h;
  const data = Buffer.alloc(width*height*3);
  for (const [row,shift] of shifts.entries()) {
    for (let y=0; y<h; y++) {
      for (let x=0; x<width; x++) {
        const sx = (x+w-shift*w)%w;
        const src = (y*w+sx)*3, dst = ((row*h+y)*width+x)*3;
        const shade = (x && !sx) || (row && !y) ? 0.68 : 1;
        for (let c=0;c<3;c++) data[dst+c]=board[src+c]*shade;
      }
    }
  }
  return sharp(data,{raw:{width,height,channels:3}}).webp({quality:91,effort:3}).toBuffer();
}

export async function buildMaruGrids(root,files,products) {
  const sources = new Map(files.filter(f=>f.local.includes('/materials/마루/')).map(f=>[f.local.normalize('NFC'),f.file]));
  const index = Object.create(null), cache = new Map(), live = {failed:0};
  const dir = join(root,'public','images','maru-grids');
  await mkdir(dir,{recursive:true});
  const queue = products.filter(p=>p.category==='마루');
  let next=0;
  async function generate(path,layout) {
    const file = sources.get(path) || sources.get(path.replace(/ +(?=\.[a-z]+$)/i,''));
    if (!file) throw new Error('Missing swatch');
    const bytes = await renderMaru(file,layout);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0,24);
    const name = hash+'_'+layout+(layout==='repeat'||layout==='square'?'_2x2':'')+'.webp';
    await writeFile(join(dir,name),bytes);
    return {grid:'/images/maru-grids/'+name};
  }
  async function worker() {
    while (next<queue.length) {
      const p=queue[next++], path=localPath(p.image), layout=maruLayout(path);
      try {
        if (!cache.has(path)) cache.set(path,generate(path,layout));
        const entry=await cache.get(path);
        index[path]=entry;
        if (p.id) index['slug:'+p.id]=entry;
        if (p.live) live[layout]=(live[layout]||0)+1;
      } catch (err) {
        if (p.live) live.failed++;
        console.warn('Maru preview unavailable',p.id,err.message);
      }
    }
  }
  await Promise.all(Array.from({length:4},worker));
  console.log('Maru preview audit',JSON.stringify(live));
  return index;
}

// Exact detail routes missing from the static catalogue. No price or stock snapshot.
export function maruFallback(products, index) {
  const known = new Set(products.filter(p=>!p.live).flatMap(p=>[p.id,p.slug]));
  const details = Object.create(null);
  for (const p of products) {
    if (!p.live || p.category!=='마루' || known.has(p.id) || !p.name || !index['slug:'+p.id]) continue;
    details[p.id] = {
      id:p.id, slug:p.id, brand:p.brand, category:p.category, name:p.name, code:p.code || '',
      image:p.image, thumbnail:p.image, images:[p.image], thickness:p.thickness,
      specs:{size:p.size,thickness:p.thickness,packing:p.unit}
    };
  }
  return details;
}
