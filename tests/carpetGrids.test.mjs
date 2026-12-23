import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { carpetSwatch, renderCarpet } from '../scripts/carpetGrids.mjs';
import { addCarpetViews, previewLabel } from '../src/utils/carpetGallery.js';
import { scenesLast } from '../src/utils/scenesLast.js';

test('square previews preserve grain and turn opposite quadrants clockwise',async()=>{
  const raw=Buffer.alloc(120*80*3);
  for(let i=0;i<120*80;i++)raw[i*3]=i%120<60?220:20;
  const src=await sharp(raw,{raw:{width:120,height:80,channels:3}}).png().toBuffer();
  const {grid,cross}=await renderCarpet(src,false);
  for(const bytes of [grid,cross]){
    const {data,info}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
    assert.deepEqual([info.width,info.height],[161,161]);
    for(const top of [0,81])for(const left of [0,81]){
      for(const y of [15,65])for(const x of [15,65]){
        const rotated=bytes===cross && top!==left;
        assert.equal(data[((top+y)*161+x+left)*3]>100,rotated?y<40:x<40);
      }
    }
  }
  const roll=await renderCarpet(src,true);
  assert.deepEqual(Object.keys(roll),['repeat']);
  const m=await sharp(roll.repeat).metadata();
  assert.deepEqual([m.width,m.height],[240,160]);
});

test('same-directory alias resolves the material, never the room or another brand',()=>{
  const root='/images/Thumbnail_Image/materials/카페트타일/스완/타일 카페트/';
  const src=root+'GP641.jpg', originals=new Map([[src.toLowerCase(),src]]);
  for(const file of ['gp641_1.jpg','GP641_사무실.jpg']) assert.equal(carpetSwatch(root+file, originals),src);
  assert.equal(carpetSwatch(root.replace('스완','코오롱')+'GP641.jpg',originals),undefined);
});

test('retain grids, place rooms last and skip broken views',()=>{
  const item={category:'카페트타일',id:1},grid='/a_2x2.webp',cross='/a_90cross.webp';
  const add=(images,broken=[])=>scenesLast(addCarpetViews(item,images,{'slug:1':{grid,cross}},new Set(broken)));
  assert.deepEqual(add(['a.jpg','office.jpg']),['a.jpg',grid,cross,'office.jpg']);
  assert.deepEqual(add(['a.jpg','old_2x2.png','old_90cross.jpg']),['a.jpg','old_2x2.png','old_90cross.jpg']);
  assert.deepEqual(add(['a.jpg'],[grid]),['a.jpg',cross]);
  assert.match(previewLabel('/images/carpet-grids/a_repeat.webp'),/롤 카페트/);
});

test('아이바닥 uses rubber previews from its legacy folder without altering the brand or scene order',()=>{
  const src='/images/Thumbnail_Image/materials/러버타일/현대/CT10.jpg';
  assert.equal(carpetSwatch(src,new Map([[src.toLowerCase(),src]])),src);
  const item={brand:'아이바닥',category:'러버타일',image:encodeURI(src)};
  const grid='/images/rubber-grids/ct_2x2.webp', cross='/images/rubber-grids/ct_90cross.webp';
  const view=images=>scenesLast(addCarpetViews(item,images,{[src]:{grid,cross}},new Set()));
  assert.deepEqual(view([src,'시공예시.jpg']),[src,grid,'시공예시.jpg']);
  assert.deepEqual(view([src,grid,cross]),[src,grid]);
  assert.equal(item.brand,'아이바닥');
  assert.match(previewLabel(grid),/2×2 무늬 예시/);
  assert.deepEqual(view([src,cross,'CT10_180cross.jpg']),[src,grid,'CT10_180cross.jpg']);
});

test('rubber rendering emits only the regular grid', async()=>{
  const input=await sharp({create:{width:50,height:50,channels:3,background:'blue'}}).png().toBuffer();
  assert.deepEqual(Object.keys(await renderCarpet(input,false,false)),['grid']);
});


test('rubber detail gallery appends two labeled color simulations and no cross',()=>{
  const src='/images/Thumbnail_Image/materials/러버타일/현대/CT10.jpg';
  const grid='/images/rubber-grids/ct_2x2.webp';
  const scenes=['/images/rubber-scenes/CT10_landing_scene.webp','/images/rubber-scenes/CT10_stairs_scene.webp'];
  const item={category:'러버타일',brand:'아이바닥',id:'러버타일-아이바닥-ct10'};
  const index={['slug:'+item.id]: {grid,scenes}};
  // Computed key must map the exact product identity.
  const result=addCarpetViews(item,[src,'/old_90cross.webp'],index,new Set());
  assert.deepEqual(scenesLast(result),[src,grid,...scenes]);
  assert.deepEqual(addCarpetViews(item,[src],index,new Set([scenes[0]])),[src,grid,scenes[1]]);
  assert.ok(scenes.every(src=>previewLabel(src).includes('실제 시공 사진 아님')));
});

test('NMR44 retires only its simulated stair scenes while retaining the verified gallery images and grid',()=>{
  const src='/images/Thumbnail_Image/materials/러버타일/현대/NMR44.jpg';
  const grid='/images/rubber-grids/nmr44_2x2.webp';
  const scenes=['/images/rubber-scenes/NMR44_landing_scene.webp','/images/rubber-scenes/NMR44_stairs_scene.webp'];
  const actual=['/images/cases/hagye-ibadak-nmr44-01.jpg','/images/cases/hagye-ibadak-nmr44-02.jpg'];
  const item={category:'러버타일',brand:'아이바닥',id:'러버타일-아이바닥-nmr44'};
  const index={['slug:'+item.id]:{grid,scenes}};
  assert.deepEqual(addCarpetViews(item,[src,...scenes,...actual],index,new Set()),[src,grid,...actual]);
  assert.deepEqual(addCarpetViews(item,[src],index,new Set()),[src,grid]);
  const other={...item,id:'러버타일-아이바닥-ct10'};
  const otherScenes=['/images/rubber-scenes/CT10_landing_scene.webp','/images/rubber-scenes/CT10_stairs_scene.webp'];
  assert.deepEqual(addCarpetViews(other,['CT10.jpg'],{['slug:'+other.id]:{grid,scenes:otherScenes}},new Set()),['CT10.jpg',grid,...otherScenes]);
});
