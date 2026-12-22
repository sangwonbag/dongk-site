import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {maruLayout,renderMaru} from '../scripts/maruGrids.mjs';
import {addCarpetViews,previewLabel} from '../src/utils/carpetGallery.js';

test('match only documented ranges and distinguish square from rectangular stone',()=>{
  const layout=dir=>maruLayout('/images/Thumbnail_Image/materials/마루/이건/'+dir+'/sample.jpg');
  assert.equal(layout('그린 스퀘어 597'),'square');
  assert.equal(layout('그린 스퀘어 395'),'stone');
  assert.equal(layout('세라 플렉스 165'),'plank');
  assert.equal(layout('세라 플렉스 143'),'repeat');
  assert.equal(layout('포레스타 G'),'plank');
  assert.equal(maruLayout('/마루/한솔/SB/스톤395/x.jpg'),'repeat');
});
test('maru never adds cross and leaves room photos last',()=>{
  const grid='/images/maru-grids/a_repeat_2x2.webp';
  const index={'slug:x':{grid,cross:'/a_90cross.webp'}};
  const apply=(images,broken=[])=>addCarpetViews({category:'마루'},images,index,new Set(broken),'x');
  const gallery=apply(['/a.jpg','/b_90cross.webp','/office.jpg']);
  assert.deepEqual(gallery,['/a.jpg',grid,'/office.jpg']);
  assert.deepEqual(apply(gallery),gallery);
  assert.deepEqual(apply(['/a.jpg'],[grid]),['/a.jpg']);
  assert.match(previewLabel(grid),/무늬 예시/);
});
test('plank joints shift along parallel rows',async()=>{
  const input=await sharp({create:{width:200,height:200,channels:3,background:'#eee'}}).png().toBuffer();
  const data=await sharp(await renderMaru(input,'plank')).greyscale().raw().toBuffer();
  assert.ok(data[960*30+240]<200 && data[960*90+240]>215);
  assert.ok(data[960*90+360]<200 && data[960*30+360]>215);
});

import {maruFallback} from '../scripts/maruGrids.mjs';
test('only add missing live maru detail routes with previews and no pricing',()=>{
  const row={live:true,category:'마루',name:'oak',id:'oak',image:'/a.png',price:123};
  const index={'slug:oak':{grid:'/a.webp'}};
  const map=maruFallback([row],index);
  assert.equal(map.oak.thumbnail,row.image);
  assert.equal(map.oak.price,undefined);
  assert.equal(maruFallback([row,{slug:'oak'}],index).oak,undefined);
  assert.equal(maruFallback([row],{}).oak,undefined);
});
