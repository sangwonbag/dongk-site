import test from 'node:test';
import assert from 'node:assert/strict';
import {decoWood} from '../scripts/decoWood.mjs';
import {addDecoGrid} from '../src/utils/decoGrid.js';
import {previewLabel} from '../src/utils/carpetGallery.js';

test('wood path review handles hidden planks and misleading directory names',()=>{
  const shape=path=>decoWood('/images/Thumbnail_Image/materials/데코타일/'+path);
  assert.equal(shape('녹수/오키드3000/우드450/NOT-3491.jpg'),null);
  assert.equal(shape('현대/골드타일마스터/MTW3011.jpg').count,1);
  assert.equal(shape('현대/골드타일레릭/RT-5201.jpg').intact,true);
  assert.equal(shape('KCC/센스레이/B0091G.jpg'),null);
  assert.equal(shape('재영/우드/세미와일드 우드/P1601.jpg').turn,false);
  assert.equal(shape('동신/아트타일/동신 아트 우드/AB6711.png').count,4);
  assert.equal(shape('대진/HOU0031.png'),null);
  assert.equal(shape('대진/HOU0001.jpg').count,2);
});
test('wood steps replace just the old flat preview and keep the other views',()=>{
  const grid='/images/deco-grids/a_plank.webp';
  const gallery=['/one.png','/old_확장.png','/a_90cross.jpg','/a_180cross.jpg','/office.jpg'];
  const add=(images,broken=new Set())=>addDecoGrid({category:'데코타일'},images,{'slug:abc':grid},broken,'abc');
  const output=add(gallery);
  assert.deepEqual(output,[gallery[0],grid,...gallery.slice(2)]);
  assert.deepEqual(add(output),output);
  assert.deepEqual(add(gallery,new Set([grid])),gallery);
  assert.match(previewLabel(grid),/계단식 확장/);
});

import {previewFallback} from '../scripts/maruGrids.mjs';
test('only missing wood routes get public preview metadata',()=>{
  const p={category:'데코타일',name:'oak',live:true,id:'wood',image:'/oak.png',price:500};
  const fallback=previewFallback([p,{...p,id:'other'}],v=>v.id==='wood');
  assert.equal(fallback.wood.thumbnail,p.image);
  assert.equal(fallback.wood.price,undefined);
  assert.equal(fallback.other,undefined);
  assert.equal(previewFallback([p,{slug:'wood'}],()=>true).wood,undefined);
});
