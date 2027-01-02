import test from 'node:test';
import assert from 'node:assert/strict';

process.env.VITE_SUPABASE_URL = 'https://inquiry-write.example.test';
process.env.VITE_SUPABASE_ANON_KEY = 'mock-key';
const calls = [];
let rejectInsert = false;
globalThis.fetch = async (url, init) => {
  calls.push({ url: new URL(url), method: init.method, headers: new Headers(init.headers), row: JSON.parse(init.body) });
  if (!rejectInsert && new URL(url).pathname === '/rest/v1/rpc/dk_submit_quote_request') {
    return Response.json({id:'12345678-1111-4000-8000-111111111111'});
  }
  return rejectInsert
    ? Response.json({ code: '42501', message: 'Mock denial' }, { status: 403 })
    : new Response(null, { status: 201 });
};

const { insertInquiry, submitChatInquiry, newInquiryId } = await import('../src/services/inquirySubmission.js');
const { createEstimateInquiry } = await import('../src/services/estimateInquiryService.js');
const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const chat = {
  name: '  예시 상호 ', phone: ' 000-0000-0000 ', address: ' 가상동 ', area: '15평',
  material_of_interest: ' 장판 ', inquiry_details: ' 오전 연락 요청 ', admin_memo: 'private'
};

function expectWrite(id) {
  assert.equal(calls.length, 1);
  const { url, method, headers, row } = calls[0];
  assert.equal(url.href, 'https://inquiry-write.example.test/rest/v1/inquiries');
  assert.equal(method, 'POST');
  assert.doesNotMatch(headers.get('prefer') || '', /return=representation|resolution=/);
  assert.match(row.id, v4);
  assert.equal(id, row.id);
  assert.equal(row.status, 'new');
  assert.equal(row.is_read, false);
  assert.equal('admin_memo' in row, false);
  assert.equal('user_id' in row, false);
  assert.equal('created_at' in row, false);
  return row;
}

test.beforeEach(() => {
  calls.length = 0;
  rejectInsert = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });
});

test('quote submission never grants ownership from an unverified local account', async () => {
  globalThis.localStorage.getItem = key => key === 'dk_auth_user' ? JSON.stringify({ id: 'local-qa' }) : null;
  const receipt = await createEstimateInquiry({
    customer_name: '가상고객', phone: '000-0000-0000', site_address: '가상동',
    work_type: '시공', site_type: '사무실', area_pyeong: 15,
    selected_items: [{ product_name: '가상 자재', product_code: 'TEST-11', quantity: 3, unit: 'BOX', unit_price: 87543 }]
  });
  assert.equal(calls.length,1);
  assert.equal(calls[0].method,'POST');
  assert.equal(calls[0].url.href,'https://inquiry-write.example.test/rest/v1/rpc/dk_submit_quote_request');
  assert.equal(calls[0].row.p_customer,null);
  const row=calls[0].row.p_request;
  assert.equal(row.is_read,false);
  assert.equal(row.status,'new');
  assert.equal('user_id' in row,false);
  assert.equal('admin_memo' in row,false);
  assert.equal(receipt.estimate_no,'EST-12345678');
  assert.equal(receipt.user_id,undefined);
  assert.equal(row.inquiry_type, '견적문의');
  assert.equal(row.request_details.selected_items[0].code, 'TEST-11');
  assert.equal(row.request_details.selected_items[0].unit, 'BOX');
  assert.doesNotMatch(JSON.stringify(row), /87543/);
});

test('public chat submits once and keeps its original content without any inbox access', async () => {
  const row = expectWrite(await submitChatInquiry(chat));
  assert.equal(row.inquiry_type, '상담문의');
  assert.equal(row.name, '예시 상호');
  assert.equal(row.customer_name, row.name);
  assert.equal(row.address, '가상동');
  assert.equal(row.message, '관심 자재: 장판\n오전 연락 요청');
  assert.equal('request_details' in row, false);
});

test('only a new, unread row can be requested by the submission helper', async () => {
  const row = expectWrite(await insertInquiry({ id: 'bad', status: 'done', is_read: true, admin_memo: 'private', created_at: 'bad' }));
  assert.notEqual(row.id, 'bad');
});

test('failed writes never fall back to a second insert or a read', async () => {
  rejectInsert = true;
  await assert.rejects(submitChatInquiry(chat), { code: '42501' });
  assert.deepEqual(calls.map(c => c.method), ['POST']);
});

test('legacy browsers use cryptographic version 4 IDs or fail without sending a weak ID', () => {
  const source = { getRandomValues: bytes => bytes.fill(255) };
  assert.equal(newInquiryId(source), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.throws(() => newInquiryId({}), /접수번호/);
});

test('a denied quote is never resubmitted as another user or read back', async () => {
  rejectInsert=true;
  await assert.rejects(createEstimateInquiry({customer_name:'가상 고객'}), {code:'42501'});
  assert.equal(calls.length,1);
  assert.equal(calls[0].method,'POST');
});
