import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localPath, renderGrid } from './decoGrids.mjs';

// Tile and stone collections keep their own layout. Plank swatches are
// sometimes entire installed panels, sometimes just one grain sample.
export function maruLayout(path) {
  if (path.includes('/그린 스퀘어 597/')) return 'square';
  if (/\/(그린 스퀘어|세라 플렉스) 395\//.test(path)) return 'stone';
  if (/\/(타일마루|진그란데|스톤|SB)\//.test(path)) return 'repeat';
  return 'plank';
}

// Number of parallel strips in the printed sample, after aligning the grain.
function printedStrips(path,w,h) {
  if (path.includes('/듀오텍스쳐/')) {
    if (w===385) return h>500 ? 5 : 8;
    if (h===318) return 5;
  }
  if (path.includes('/진오리진/') && w>500) return 8;
  if (path.includes('/진 테라/') && w>500) return 6;
  if (path.includes('/진 테라 맥스/') && w>500) return 5;
  if (path.includes('/강화마루/')) return path.includes('/클릭/클릭/') ? 4 : 8;
  if (path.includes('/SB강/')) return 4;
  if (path.includes('/울트라강/')) return 2;
  if (path.includes('/프리미엄 텍스쳐/')) return path.includes('/ROYAL/') ? 6 : 4;
  return 1;
}

// A joint across a strip changes most pixels on the same scan line.
// Sample the longest uninterrupted section to avoid baking in extra seams.
function clearRun(data,width,height,left,right) {
  const cuts=[2];
  for(let y=4;y<height-3;y++) {
    let sum=0;
    for(let x=left;x<right;x++) {
      const i=(y*width+x)*3;
      sum+=data[i+1]-data[i+1-width*3];
    }
    if (Math.abs(sum)>5*(right-left)) cuts.push(y);
  }
  cuts.push(height-2);
  let top=2,span=0;
  for(let i=1;i<cuts.length;i++) {
    const length=cuts[i]-cuts[i-1];
    if(length>span) { top=cuts[i-1]; span=length; }
  }
  return span>=height*0.23 ? [top+2,span-4] : [2,height-4];
}

async function plankPreview(input,path) {
  const {width:w,height:h}=await sharp(input).metadata();
  const count=printedStrips(path,w,h);
  const turn=count>1 ? /\/(울트라강|프리미엄 텍스쳐)\//.test(path) : w>h;
  const {data,info}=await sharp(input).rotate(turn?90:0)
    .flatten({background:'#fff'}).toColourspace('srgb').removeAlpha().raw()
    .toBuffer({resolveWithObject:true});
  const {width,height}=info;
  const pitch=width/count;
  const margin=Math.max(2,Math.round(pitch*0.06));
  const strips=Array.from({length:count},(_,i)=>{
    const left=Math.round(i*pitch)+margin,right=Math.round((i+1)*pitch)-margin;
    const [top,span]=count===1 ? [2,height-4] : clearRun(data,width,height,left,right);
    return {left,right,top,span};
  });
  // A wider field, with one continuous stair step across each group.
  // The DUO panel uses five positions. Eagon catalogue pp. 8–11 uses four.
  const duo=path.includes('/듀오텍스쳐/');
  const stepCount=duo?5:4, boardWidth=96, boardHeight=duo?640:768;
  const side=boardWidth*12;
  const frame=Buffer.alloc(side*side*3);
  const raw={width,height,channels:3};
  for(let col=0;col<12;col++) {
    const offset=(col%stepCount)*boardHeight/stepCount;
    for(let row=0;row*boardHeight-offset<side;row++) {
      const y0=row*boardHeight-offset;
      const s=strips[(col+row*3+Math.floor(col/count))%count];
      const sw=s.right-s.left;
      const cw=Math.min(sw,Math.max(Math.ceil(sw*(count===1 ? 0.15 : 0.65)),Math.round(s.span*boardWidth/boardHeight)));
      const ch=Math.min(s.span,Math.round(cw*boardHeight/boardWidth));
      const left=s.left+Math.round((sw-cw)*((col*7+row*3)%13)/12);
      const top=s.top+Math.round((s.span-ch)*((col*3+row*7)%11)/10);
      const board=await sharp(data,{raw}).extract({left,top,width:cw,height:ch})
        .resize(boardWidth,boardHeight,{fit:'fill'}).raw().toBuffer();
      for(let y=Math.max(0,-y0);y<Math.min(boardHeight,side-y0);y++) {
        const i=((y+y0)*side+col*boardWidth)*3;
        board.copy(frame,i,y*boardWidth*3,(y+1)*boardWidth*3);
        const seam=y===0 || y===1;
        const end=i+(seam ? boardWidth*3 : 6);
        for(let j=i;j<end;j++) {
          const highlight=seam ? y===1 : j>=i+3;
          frame[j]=highlight ? frame[j]+(255-frame[j])*0.10 : frame[j]*0.81;
        }
      }
    }
  }
  return sharp(frame,{raw:{width:side,height:side,channels:3}}).webp({quality:91,effort:3}).toBuffer();
}

export async function renderMaru(input, layout, path='') {
  if (layout==='plank') return plankPreview(input,path);
  if (layout === 'repeat' || layout === 'square') return renderGrid(input);
  const meta = await sharp(input).metadata();

  // Align the entire swatch to the long edge once. Never turn alternate boards.
  const board = await sharp(input).rotate(meta.height >= meta.width ? 90 : 0)
    .resize({width:480,height:237,fit:'cover',position:'centre'})
    .flatten({background:'#fff'}).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const shifts = [0.5,0,0.5];
  const h = 237, w = 480, width = 2*w, height = shifts.length*h;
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
    const bytes = await renderMaru(file,layout,path);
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
