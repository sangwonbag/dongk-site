import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInquiryRow, filterInquiries, findInquiry, readInquiry } from '../src/utils/inquiryInbox.js';
import { getLoginDestination } from '../src/utils/urlUtils.js';
import { normalizeQuote } from '../src/utils/inquiryQuote.js';

const id = 'dbaa0031-54df-4f9f-91cc-dce86342dad6';
const past = readInquiry({
  id, name: '시공 문의', address: '서울 테스트동', phone: '010-0000-1234',
  inquiry_type: '견적문의', created_at: '2026-12-04T16:04:34Z', status: 'new', is_read: null,
  message: '[작업유형: 철거 후 시공] [현장: 사무실]\n[예상평수: 20평]\n[희망일: 2026-12-27]\n[상담방법: 전화 상담]\n\n' +
    '[선택 자재 목록]\n- LX 보타닉 (우드) (AB-3084) : 17.5평\n- KCC 센스 (-) : 2.5평\n' +
    '[선택 부자재]: 본드\n[추가 부자재]: 실리콘\n[고객 요청사항]\n오후 연락\n- 가상자재 (XX) : 123평'
});
const chat = readInquiry({
  id: 'e7f91235-f398-4be3-bb5c-3622e005f9d0', customer_name: '상담 문의', status: 'done', is_read: true,
  inquiry_type: '상담문의', message: '일반 문의', full_transcript: [{role:'user', content:'상담 내역'}], admin_memo:'연락 완료'
});
const rows = [past, chat];

test('historical material lines preserve decimals, extra parentheses, accessories and customer text', () => {
  assert.equal(past.items.length, 2);
  assert.equal(past.items[0].quantity, 17.5);
  assert.equal(past.items[0].name, 'LX 보타닉 (우드)');
  assert.equal(past.items[1].code, '');
  assert.equal(past.work, '철거 후 시공');
  assert.equal(past.date, '2026-12-27');
  assert.equal(past.received, '2026-12-05 01:04');
  assert.equal(past.accessories, '본드, 실리콘');
  assert.match(past.memo, /가상자재/);
});

test('search exact Gmail reference, contact, code, admin memo and a mix of fields', () => {
  for (const search of ['AB3084', '01000001234', '0000-1234', '서울 1234 철거', 'EST-' + id, 'EST-DBAA0031']) {
    assert.deepEqual(filterInquiries(rows, { search }), [past]);
  }
  assert.deepEqual(filterInquiries(rows, { search: '연락완료 상담내역' }), [chat]);
  assert.deepEqual(filterInquiries(rows, { status: 'new', unread: true }), [past]);
  assert.deepEqual(filterInquiries(rows, { status: 'done', unread: true }), []);
  assert.deepEqual(filterInquiries(rows, { type: '상담문의' }), [chat]);
  assert.equal(chat.memo, '일반 문의');
});

test('open one and only one matching request even with unread filter or short code', () => {
  assert.equal(findInquiry(rows, id), past);
  assert.equal(findInquiry(rows, 'EST-DBAA0031'), past);
  assert.equal(findInquiry(rows, 'INQ-' + chat.id), chat);
  assert.equal(findInquiry([...rows, { id: 'dbaa0031-xxxx' }], 'DBAA0031'), null);
  assert.equal(findInquiry(rows, 'unknown'), null);
});

test('one submission preserves actual units and quantities, ignores cart prices and nested data', () => {
  const request = buildInquiryRow({
    customer_name: '예시 고객', phone: '010-0000-3333', site_address: '가상동', site_detail_address: '12호',
    work_type: '시공', area_pyeong: 22, request_memo: '방문 전 연락', accessory_options: ['본드'],
    selected_items: [{ brand: 'KCC', product_name: '센스', product_code:'TEST-876', quantity: 6, unit: 'BOX',
      unit_price: 99999, supply_amount: 999999, unitPrice: 33333, spec: { nested: 'private' } }]
  });
  assert.equal(request.status, 'new');
  assert.equal(request.is_read, false);
  assert.equal(request.address, '가상동 12호');
  assert.match(request.message, /6BOX/);
  assert.doesNotMatch(JSON.stringify(request), /99999|33333|private|supply_amount|unitPrice/);
  const row = readInquiry({id, ...request});
  assert.equal(row.items.length, 1);
  assert.equal(row.items[0].unit, 'BOX');
  assert.equal(normalizeQuote({ items: row.items }).items[0].unitPrice, 0);
  assert.deepEqual(filterInquiries([row], {search:'test876'}), [row]);
});

test('login returns admins to the exact message instead of a pending checkout', () => {
  const target = '/admin/inquiries?id=' + id;
  assert.equal(getLoginDestination(target, 'admin', true), target);
  assert.equal(getLoginDestination(target, 'staff'), target);
  assert.equal(getLoginDestination(target, 'user'), '/');
  assert.equal(getLoginDestination('//example.test', 'admin'), '/admin');
  assert.equal(getLoginDestination('/login?redirect=x', 'user'), '/');
  assert.equal(getLoginDestination('/materials', 'user', true), '/checkout');
});
