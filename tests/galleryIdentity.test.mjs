import test from 'node:test';
import assert from 'node:assert/strict';
import { uniqueGallery } from '../src/utils/galleryIdentity.js';
import { equivalent } from '../scripts/galleryAudit.mjs';

test('local, encoded storage and repeated sheet share one slot with fallback', () => {
  const local = '/images/재영/T2201.jpg';
  const key = '2d7b168f80f8ea8588b038f36085db59.jpg';
  const storage = 'https://project.supabase.co/storage/v1/object/public/materials/' + key;
  const sheet = '/T2201_2x2.png';
  const ids = { [local]:0, [key]:0, [sheet]:0 };
  const first = encodeURI(local) + '?v=2';
  assert.deepEqual(uniqueGallery([first, storage, sheet, '/room.jpg'], ids), [first, '/room.jpg']);
  assert.deepEqual(uniqueGallery([storage, sheet], ids), [storage]);
  assert.deepEqual(uniqueGallery([sheet], ids), [sheet]);
});

test('retain changed quadrants, different crops and subtly different solid swatches', () => {
  const tile = Array(4096).fill(190);
  const other = tile.map(v => v + 1);
  const original = {tiles:[tile], aspect:1};
  assert.ok(equivalent(original, {tiles:Array(4).fill(tile), aspect:1}));
  assert.ok(!equivalent(original, {tiles:[tile, tile, other, tile], aspect:1}));
  assert.ok(!equivalent(original, {tiles:[tile], aspect:1.4}));
  assert.ok(!equivalent(original, {tiles:[other], aspect:1}));
});
