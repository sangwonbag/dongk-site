import test from 'node:test';
import assert from 'node:assert/strict';
import { uniqueGallery } from '../src/utils/galleryIdentity.js';
import { equivalent, isSingleSwatch } from '../scripts/galleryAudit.mjs';

test('only single swatches participate in content comparisons', () => {
  assert.ok(isSingleSwatch('/재영/T2201.jpg'));
  assert.ok(isSingleSwatch('/LX/DLX090.jpg'));
  for (const name of ['T2201_2x2', 'TS5503P_90cross', 'TS5503P_180cross', 'A_2×2_90도',
    'A_2x2_90cross', 'A_확장', 'OA317_1', 'A_시공', 'A_install', 'A_교차']) {
    assert.equal(isSingleSwatch('/images/' + name + '.jpg'), false, name);
  }
});

test('retain original, regular layout, rotated layout and room with storage fallback', () => {
  const local = '/images/재영/T2201.jpg';
  const key = '2d7b168f80f8ea8588b038f36085db59.jpg';
  const storage = 'https://project.supabase.co/storage/v1/object/public/materials/' + key;
  const sheet = '/T2201_2x2.png';
  const cross = '/T2201_90cross.png';
  const ids = { [local]:0, [key]:0, [sheet]:'sheet', [cross]:'cross' };
  const first = encodeURI(local) + '?v=2';
  assert.deepEqual(uniqueGallery([first, storage, sheet, cross, '/room.jpg'], ids),
    [first, sheet, cross, '/room.jpg']);
  assert.deepEqual(uniqueGallery([storage, sheet], ids), [storage, sheet]);
});

test('retain different crops and subtly different solid swatches', () => {
  const pixels = Array(4096).fill(190);
  const original = {pixels, aspect:1};
  assert.ok(equivalent(original, original));
  assert.ok(!equivalent(original, {pixels, aspect:1.4}));
  assert.ok(!equivalent(original, {pixels:pixels.map(v => v + 1), aspect:1}));
});
