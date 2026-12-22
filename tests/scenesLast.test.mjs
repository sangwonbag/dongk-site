import test from 'node:test';
import assert from 'node:assert/strict';
import { scenesLast } from '../src/utils/scenesLast.js';
import { sortProductImagesByType } from '../src/utils/productImageResolver.js';
import { addDecoGrid } from '../src/utils/decoGrid.js';

test('TS5508 keeps all rotations ahead of the installed room', () => {
  const files = ['TS5508P.webp','TS5508P_2x2.webp','TS5508P_90cross.jpg','TS5508P_180cross.jpg','TS5508P_사무실.jpg'];
  const sorted = sortProductImagesByType([files[4],files[2],files[0],files[3]],'TS5508P');
  assert.deepEqual(sorted, [files[0],files[2],files[3],files[4]]);
  const grid = addDecoGrid({category:'데코타일',id:1},sorted,{'slug:1':files[1]},new Set());
  assert.deepEqual(scenesLast(grid), files);
});

test('storage aliases, declared installations and rooms end up last in stable order', () => {
  const images = ['hash.jpg','a.jpg','extra.jpg','b.jpg','office.jpg','c.jpg'];
  const sorted = scenesLast(images,[{image_url:'/catalog/01.jpg',image_type:'installation'}],
    ['extra.jpg'],{'/catalog/01.jpg':0,'hash.jpg':0});
  assert.deepEqual(sorted, ['a.jpg','b.jpg','c.jpg','hash.jpg','extra.jpg','office.jpg']);
});

test('encoded and catalog scene names across categories, without classifying carpet swatches as cafes', () => {
  const scenes = [encodeURI('시공예시.jpg'), '마루_연출.webp', 'OA317_2.webp','/catalog_scenes/01.jpg','collection_scene.jpg'];
  const other = ['카페트타일.jpg','OA317_1.webp','wood_180cross.jpg','A_3.png'];
  assert.deepEqual(scenesLast([...scenes,...other]),other.concat(scenes));
  assert.deepEqual(scenesLast([]),[]);
  assert.deepEqual(scenesLast(scenes),scenes);
});
