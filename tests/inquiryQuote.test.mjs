import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuote, quoteTotals } from '../src/utils/inquiryQuote.js';

test('a saved quote round-trips while internal data stays out of the print model', () => {
  const quote = normalizeQuote({
    items: [{ product_name: '우드', product_code: '0012', unit_price: '24,000', quantity: '3.5', cost_price: 500 }],
    notes: '출고 전 연락', validUntil: '2027-01-31', admin_memo: '직원용', message: '원본 상담'
  });
  assert.equal(quote.items[0].code, '0012');
  assert.equal(quote.items[0].unitPrice, 24000);
  assert.equal(quote.items[0].quantity, 3.5);
  assert.equal(quote.notes, '출고 전 연락');
  assert.equal(quote.validUntil, '2027-01-31');
  assert.doesNotMatch(JSON.stringify(quote), /직원용|원본 상담|cost_price/);
  assert.deepEqual(normalizeQuote(quote), quote);
});

test('separate VAT applies once to discounted materials and all additional charges', () => {
  const quote = {
    items: [{ quantity: 2.5, unitPrice: 25000 }, { quantity: 3, unitPrice: 32000 }],
    labor: 80000, demolition: 30000, accessories: 5000, shipping: 15000, other: 505,
    discount: 9000, vatIncluded: false
  };
  assert.deepEqual(quoteTotals(quote), {
    lineTotals: [62500, 96000], materials: 158500, extras: 130505,
    discount: 9000, subtotal: 280005, vat: 28001, total: 308006
  });
  const included = quoteTotals({ ...quote, vatIncluded: true });
  assert.equal(included.total, 280005);
  assert.equal(included.vat, 0);
});

test('fractional quantities round each line to won before summing', () => {
  const totals = quoteTotals({ items: [
    { quantity: 1.005, unitPrice: 100 },
    { quantity: '1.005', unitPrice: 100 },
    { quantity: 0, unitPrice: 50000 }
  ] });
  assert.deepEqual(totals.lineTotals, [101, 101, 0]);
  assert.equal(totals.materials, 202);
});

test('labor-only estimates and excess discounts never produce negative totals', () => {
  assert.equal(quoteTotals({ labor: 100000 }).total, 110000);
  const totals = quoteTotals({ labor: 100000, discount: 150000 });
  assert.equal(totals.discount, 100000);
  assert.equal(totals.total, 0);
  assert.equal(totals.vat, 0);
});

test('blank or corrupted records do not invent fees, expiry dates or customer notes', () => {
  const quote = normalizeQuote({
    items: [null, { quantity: -2, unitPrice: Infinity }], shipping: '미정',
    accessories: -5000, notes: {}, validUntil: '2027-02-30', vatIncluded: 'false'
  });
  assert.equal(quoteTotals(quote).total, 0);
  assert.equal(quote.validUntil, '');
  assert.equal(quote.notes, '');
  assert.equal(quote.vatIncluded, false);
  assert.equal(quoteTotals(null).total, 0);
});
