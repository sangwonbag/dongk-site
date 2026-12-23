import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SCENES = ['landing', 'stairs'];
const CACHE = new Map();
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const luma = (r,g,b) => .2126*r + .7152*g + .0722*b;
function segmentDistance(px,py,x1,y1,x2,y2) {
  const t=clamp(((px-x1)*(x2-x1)+(py-y1)*(y2-y1))/((x2-x1)**2+(y2-y1)**2),0,1);
  return Math.hypot(px-x1-(x2-x1)*t,py-y1-(y2-y1)*t);
}

// Color is sampled from the catalog swatch, not from its filename or product name.
export async function swatchColor(input) {
  const {data,info} = await sharp(input).rotate().flatten({background:'#fff'}).resize(128,128,{fit:'cover'}).extract({left:32,top:32,width:64,height:64}).removeAlpha().raw().toBuffer({resolveWithObject:true});
  if (info.channels !== 3) throw Error('Expected RGB swatch');
  const totals=[0,0,0];
  for(let i=0;i<data.length;i+=3) for(let ch=0;ch<3;ch++) totals[ch]+=data[i+ch];
  return totals.map(n=>n/(64*64));
}

async function loadScene(root,name) {
  const directory=join(root,'scripts','assets','rubber-scenes');
  const {data,info}=await sharp(join(directory,name+'.jpg')).rotate().resize(1280,1280,{fit:'inside',withoutEnlargement:true}).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height}=info;
  // AI-generated floor matte, enlarged slightly to pick up the narrow stair edges.
  // The original photo's color and brightness additionally protect walls, metal and black trim.
  const mask=await sharp(join(directory,name+'-mask.png')).resize(width,height,{fit:'fill'}).greyscale().blur(6).raw().toBuffer();
  const alpha=new Float32Array(width*height);
  const samples=[];
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const p=y*width+x,i=p*3;
    const [r,g,b]=[data[i],data[i+1],data[i+2]];
    const bright=luma(r,g,b), warm=clamp(Math.min((r-b-4)/12,(g-b-1)/8,(r-g+2)/8),0,1);
    // Never alter the wooden door or the wall-mounted handrails.
    const xx=x/width,yy=y/height;
    const px=xx*960, py=yy*1280;
    const inScene=name==='stairs' ? py>281-.047*px && (yy>.655 || xx>.225) && (yy>.49 || xx<.70) : yy>.22;
    // The three lower diagonal balusters occlude the floor. Protect their
    // metallic reflections explicitly rather than treating them as brown tile.
    const railDistance=name==='stairs'?Math.min(
      segmentDistance(px,py,733,593,708,666),
      segmentDistance(px,py,746,604,724,665),
      segmentDistance(px,py,786,594,724,776),
      segmentDistance(px,py,889,610,769,842)
    ):Infinity;
    const railProtection=clamp((railDistance-5.5)/2,0,1);
    const near=clamp((mask[p]-10)/36,0,1);
    const light=clamp((bright-45)/30,0,1);
    // Weakly saturated specular pixels remain original, like the flash reflection.
    alpha[p]=inScene?near*warm*light*railProtection:0;
    if(mask[p]>230 && warm>.85 && bright>80 && bright<220 && inScene) samples.push(bright);
  }
  if(!samples.length) throw Error('Empty rubber floor selection: '+name);
  samples.sort((a,b)=>a-b);
  const base=samples[Math.floor(samples.length*.53)];
  return {data,width,height,alpha,base};
}
async function sceneData(root,name) {
  const key=root+':'+name;
  if(!CACHE.has(key)) CACHE.set(key,loadScene(root,name));
  return CACHE.get(key);
}

export async function renderRubberScene(root,name,target) {
  const {data,width,height,alpha,base}=await sceneData(root,name);
  const output=Buffer.from(data);
  for(let p=0;p<alpha.length;p++){
    const a=alpha[p];if(a<.005) continue;
    const i=p*3;const value=luma(data[i],data[i+1],data[i+2]);
    // Preserve the rubber's embossing, shadows and photographic light falloff;
    // preserve sharp specular highlights even on darker target colors.
    const shade=clamp(value/base,.22,1.10);
    const highlight=Math.max(0,value-base*1.10)*1.10;
    for(let ch=0;ch<3;ch++){
      const colored=clamp(target[ch]*shade+highlight,0,255);
      output[i+ch]=Math.round(data[i+ch]*(1-a)+colored*a);
    }
  }
  return sharp(output,{raw:{width,height,channels:3}}).webp({quality:87,effort:4}).toBuffer();
}

export async function buildRubberScenes(root,source,code) {
  const normalized=String(code||'').toUpperCase();
  if(!/^[A-Z]+[0-9]+$/.test(normalized)) throw Error('Invalid rubber product code');
  const target=await swatchColor(source);
  const directory=join(root,'public','images','rubber-scenes');
  await mkdir(directory,{recursive:true});
  return Promise.all(SCENES.map(async name=>{
    const filename=normalized+'_'+name+'_scene.webp';
    await writeFile(join(directory,filename),await renderRubberScene(root,name,target));
    return '/images/rubber-scenes/'+filename;
  }));
}
