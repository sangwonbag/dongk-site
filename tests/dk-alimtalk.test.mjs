import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMessage, createHandler } from '../supabase/functions/dk-alimtalk/index.mjs';

const ids = { QUOTE_ADMIN: 'KA01', QUOTE_CUSTOMER: 'KA02', PAID_ADMIN: 'KA03', PAID_CUSTOMER: 'KA04' };
const settings = { ids, pfId: 'PFtest', apiKey: 'test-key', apiSecret: 'test-secret' };
const env = {
  SUPABASE_URL: 'https://db.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test-db-key',
  SOLAPI_PF_ID: settings.pfId, SOLAPI_API_KEY: settings.apiKey, SOLAPI_API_SECRET: settings.apiSecret,
  ...Object.fromEntries(Object.entries(ids).map(([key, id]) => ['SOLAPI_' + key, id])),
};
const source = 'abcd0123-1234-4123-8123-123456789abc';
const admin = {
  id: '11111111-1111-4111-8111-111111111111', source_id: source, kind: 'quote',
  lease: 'lease-1', audience: 'admin', mobile: '01000000001',
};
const customer = {
  ...admin, id: '22222222-2222-4222-8222-222222222222',
  lease: 'lease-2', audience: 'customer', mobile: '01000000002',
};
const token = 'a'.repeat(64);
const request = (value = token, body) => new Request('https://edge.invalid/', {
  method: 'POST', headers: value ? { 'x-dk-alimtalk-token': value } : {}, body: JSON.stringify(body),
});
const accepted = {
  groupInfo: { count: { registeredSuccess: 1 } }, failedMessageList: [],
  messageList: [{ statusCode: '2000', messageId: 'Mtest' }],
};

test('all four templates use only approved variables and expose the detail ID only to staff', () => {
  const paid = { kind: 'paid', amount: 275000, order_no: 'DK-1234' };
  const quoteVars = { '#{접수번호}': 'EST-ABCD0123' };
  const paidVars = { '#{주문번호}': 'DK-1234', '#{결제금액}': '275,000' };
  for (const [job, templateId, variables] of [
    [customer, 'KA02', quoteVars],
    [admin, 'KA01', { ...quoteVars, '#{상세ID}': source }],
    [{ ...customer, ...paid }, 'KA04', paidVars],
    [{ ...admin, ...paid }, 'KA03', { ...paidVars, '#{상세ID}': source }],
  ]) {
    const result = buildMessage({ ...job, address: 'private', inquiry: 'private' }, settings);
    assert.deepEqual(result, {
      apiKey: settings.apiKey, apiSecret: settings.apiSecret, pfId: settings.pfId,
      templateId, variables, to: job.mobile, requestId: job.id,
    });
  }
  for (const invalid of [
    { mobile: '123' }, { audience: 'other' }, { source_id: '/?redirect' }, { kind: 'unpaid' },
    { ...paid, amount: 0 }, { ...paid, amount: 0.5 }, { ...paid, order_no: 'https://unknown.invalid/' },
  ]) assert.equal(buildMessage({ ...customer, ...invalid }, settings), null);
});

test('refuses missing or invalid tokens, missing settings and reused template IDs before any fetch', async () => {
  let calls = 0;
  for (const [input, override, status] of [
    [new Request('https://edge.invalid/'), {}, 405],
    [request(''), {}, 401], [request('bad'), {}, 401],
    [request(), { SOLAPI_PAID_ADMIN: '' }, 503],
    [request(), { SOLAPI_QUOTE_ADMIN: ids.PAID_ADMIN }, 503],
    [request(), { SOLAPI_API_SECRET: ' ' }, 503],
    [request(), { SUPABASE_SERVICE_ROLE_KEY: '' }, 503],
  ]) {
    const config = { ...env, ...override };
    const handle = createHandler(key => config[key], async () => { calls += 1; });
    assert.equal((await handle(input)).status, status);
  }
  assert.equal(calls, 0);
});

test('ignores supplied recipients and templates and records each claimed result independently', async () => {
  const invalid = { ...customer, id: '33333333-3333-4333-8333-333333333333', lease: 'lease-3', mobile: 'invalid' };
  const sent = [];
  let claim;
  let complete;
  const handle = createHandler(key => env[key], async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.endsWith('/dk_claim_alimtalk')) {
      claim = body;
      return Response.json([admin, customer, invalid]);
    }
    if (url.endsWith('/dk_complete_alimtalk')) {
      complete = body;
      return Response.json(3);
    }
    const [message] = body.messages;
    sent.push([message.to, message.kakaoOptions.templateId]);
    return Response.json(message.to === admin.mobile
      ? { failedMessageList: [{ statusCode: '1010', statusMessage: 'private-data' }] } : accepted);
  });
  const response = await handle(request(token, { to: '01000000003', templateId: 'KA99', mobile: '01000000003' }));
  assert.deepEqual(claim, { p_token: token });
  assert.deepEqual(sent, [[admin.mobile, 'KA01'], [customer.mobile, 'KA02']]);
  assert.deepEqual(complete, { p_results: [
    { id: admin.id, lease: admin.lease, status: 'rejected', code: '1010' },
    { id: customer.id, lease: customer.lease, status: 'accepted', code: '2000', messageId: 'Mtest' },
    { id: invalid.id, lease: invalid.lease, status: 'rejected', code: 'INVALID_JOB' },
  ] });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { processed: 3 });
});

test('acknowledgement errors never trigger another send and consumed tokens cannot replay a batch', async () => {
  for (const failAck of [() => Response.json(0), () => { throw new Error('private-data'); }]) {
    let claims = 0;
    let sends = 0;
    let acks = 0;
    const handle = createHandler(key => env[key], async url => {
      if (url.endsWith('/dk_claim_alimtalk')) return Response.json(++claims === 1 ? [customer] : null);
      if (url.endsWith('/dk_complete_alimtalk')) { acks += 1; return failAck(); }
      sends += 1;
      return Response.json(accepted);
    });
    const failed = await handle(request());
    assert.equal(failed.status, 502);
    assert.deepEqual(await failed.json(), { error: 'unconfirmed' });
    const replay = await handle(request());
    assert.equal(replay.status, 401);
    assert.deepEqual(await replay.json(), { error: 'unauthorized' });
    assert.equal(claims, 2);
    assert.equal(acks, 1);
    assert.equal(sends, 1);
  }
});
