import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { renderGrid, existingLayouts } from '../scripts/decoGrids.mjs';
import { addDecoGrid } from '../src/utils/decoGrid.js';

test('four same-direction copies keep rectangular proportions',async()=>{
  const pixels = Buffer.alloc(90*30*3);
  for(let y=0;y<30;y++) for(let x=0;x<90;x++) {
    const i=(y*90+x)*3;
    pixels[i]=x<45?210:30;
    pixels[i+1]=y<15?210:30;
  }
  const input=await sharp(pixels,{raw:{width:90,height:30,channels:3}}).png().toBuffer();
  const {data,info}=await sharp(await renderGrid(input)).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,181);
  assert.equal(info.height,61);
  for(const left of [0,91]) for(const top of [0,31]){
    for(const x of [10,70]) for(const y of [5,23]){
      const i=((top+y)*181+left+x)*3;
      assert.equal(data[i]>120,x<45);
      assert.equal(data[i+1]>120,y<15);
    }
  }
});

test('keep existing layouts, cross views and installations without duplicating layouts',()=>{
  const item={category:'데코타일',image:'/tile.webp'};
  const grid='/tile_2x2.webp';
  const add=(images,broken=new Set())=>addDecoGrid(item,images,{[item.image]:grid},broken,'sku');
  const images=[item.image,'/tile_90cross.jpg','/tile_180cross.jpg','/tile_install.jpg'];
  assert.deepEqual(add(images),[item.image,grid,...images.slice(1)]);
  for(const path of [grid,'/tile_확장.png','/OA317_1.webp']){
    const existing=[...images,path];
    assert.deepEqual(add(existing),existing);
  }
  assert.deepEqual(add(images,new Set([grid])),images);
  assert.deepEqual(addDecoGrid({...item,category:'장판'},images,{[item.image]:grid},new Set()),images);
  assert.equal(existingLayouts([{local:'/images/Thumbnail_Image/materials/데코타일/재영/T2201_2x2.png'}]).size,1);
});

test('catalog panels, embedded grids and multi-plank sources stay distinct', async()=>{
  const {sourceKind} = await import('../scripts/decoGrids.mjs');
  const base = '/images/catalog-20261221/';
  assert.equal(sourceKind(base+'LGC500.webp'), 'diagram');
  assert.equal(sourceKind(base+'OAP0052.webp'), 'embedded');
  assert.equal(sourceKind(base+'B5233B.webp'), 'brick');
  assert.equal(sourceKind('/images/데코타일/대진/DMO12.webp'), 'single');
  const input=await sharp({create:{width:900,height:400,channels:3,background:'white'}}).png().toBuffer();
  const result=await sharp(await renderGrid(input,'brick')).metadata();
  assert.equal(result.width,893);
  assert.equal(result.height,393);
});

test('a shared slug uses the generated fallback only when the catalog sheet is absent', () => {
  const item = {category:'데코타일', id:'B0123J'};
  const sheet = '/images/catalog-20261221/B0123J.webp';
  const original = '/B0123J.jpg';
  const grid = '/images/deco-grids/test_2x2.webp';
  const index = {['embedded:'+sheet]:true, 'slug:B0123J':grid};
  const add = urls => addDecoGrid(item, urls, index, new Set(), item.id);
  assert.deepEqual(add([original, sheet]), [original, sheet]);
  assert.deepEqual(add([sheet]), [sheet]);
  assert.deepEqual(add([original]), [original,grid]);
});
