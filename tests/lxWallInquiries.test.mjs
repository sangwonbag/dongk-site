import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLxWallInquiries } from '../src/data/lxWallInquiries.mjs';
import { seedQuoteItems, quotePayloadItems, mergeQuoteItems } from '../src/utils/quickOrder.mjs';

const find = (query, scope = {}) => findLxWallInquiries({ query, ...scope });
test('only the two requested LX fire-rated wall coverings have inquiry shortcuts', () => {
  const lines = find('LX 방염벽지');
  assert.deepEqual(lines.map(item => item.name), ['F디아망/방염', 'F천정지 (10평)']);
  assert.deepEqual(find('', { category: '벽지', brand: 'LX하우시스' }), lines);
  assert.deepEqual(find('방염', { category: '전체', brand: '전체' }), lines);
  assert.deepEqual(find('LX F 디아망 / 방염'), [lines[0]]);
  assert.deepEqual(find('F천정지(10평)'), [lines[1]]);
  assert.deepEqual(find('방염 천장지 10평'), [lines[1]]);
  assert.deepEqual(find('', { category: '벽지', line: '디아망' }), [lines[0]]);
  for (const query of ['', 'F', 'F실크', 'F포티스', 'PR002-13', 'F8175-01', '신한 방염', '일반 천정지']) {
    assert.deepEqual(find(query), []);
  }
  assert.deepEqual(find('방염', { category: '마루' }), []);
  assert.deepEqual(find('방염', { category: '벽지', brand: '신한' }), []);
});

test('inquiry handoff preserves rolls and names without a sale price or guessed SKU', () => {
  const lines = find('LX 방염');
  for (const item of lines) {
    assert.equal(item.price, undefined);
    const selected = seedQuoteItems({ fromProduct: true, quoteItems: [item] }, [{ id: 'unrelated' }]);
    assert.equal(mergeQuoteItems(selected, [item]).length, 1);
    const [payload] = quotePayloadItems(selected);
    assert.equal(payload.unit, '롤');
    assert.equal(payload.quantity, 1);
    assert.equal(payload.product_name, item.name);
    assert.equal(payload.product_code, null);
    assert.equal(payload.unit_price, 0);
    assert.equal(payload.supply_amount, 0);
    assert.match(payload.spec, /가격 문의/);
  }
});
