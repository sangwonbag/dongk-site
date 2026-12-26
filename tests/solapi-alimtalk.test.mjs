import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { sendAlimtalk } from '../supabase/functions/dk-alimtalk/solapi-alimtalk.mjs';

const params = {
  apiKey: 'sample-key', apiSecret: 'sample-secret', pfId: 'PFtest', templateId: 'KAtest',
  to: '01000000000', variables: { '#{주문번호}': 'TEST-123' }, requestId: 'delivery-1',
};
const accepted = {
  groupInfo: { status: 'SENDING', count: { registeredSuccess: 1, registeredFailed: 0 } },
  failedMessageList: [],
  messageList: [{ statusCode: '2000', messageId: 'M4Vtest' }],
};
const respond = (data, status = 200) => async () => Response.json(data, { status });

test('signs a single template-only Kakao request and never falls back to SMS', async () => {
  const calls = [];
  const capture = async (url, options) => {
    calls.push({ url, ...options });
    return Response.json(accepted);
  };
  const result = await sendAlimtalk(params, capture);
  assert.deepEqual(result, { status: 'accepted', code: '2000', messageId: 'M4Vtest' });
  assert.equal(calls.length, 1);
  const { url, method, redirect, headers, body, signal } = calls[0];
  assert.equal(url, 'https://api.solapi.com/messages/v4/send-many/detail');
  assert.equal(method, 'POST');
  assert.equal(redirect, 'error');
  assert.ok(signal instanceof AbortSignal);
  assert.equal(headers['Content-Type'], 'application/json');
  const [, date, salt, sig] = headers.Authorization.match(
    /^HMAC-SHA256 apiKey=sample-key, date=([^,]+), salt=([0-9a-f]{32}), signature=([0-9a-f]{64})$/,
  );
  assert.equal(new Date(date).toISOString(), date);
  assert.equal(sig, createHmac('sha256', params.apiSecret).update(date + salt).digest('hex'));
  assert.deepEqual(JSON.parse(body), {
    messages: [{
      type: 'ATA', to: params.to, customFields: { requestId: params.requestId },
      kakaoOptions: { pfId: 'PFtest', templateId: 'KAtest', variables: params.variables, disableSms: true },
    }],
    strict: true, showMessageList: true,
  });
  await sendAlimtalk({ ...params, from: '0200000000' }, capture);
  assert.ok(!calls[1].headers.Authorization.includes(salt));
  const [second] = JSON.parse(calls[1].body).messages;
  assert.equal(second.from, '0200000000');
  assert.equal(second.kakaoOptions.disableSms, true);
});

test('invalid credentials, recipient or variables fail before any request', async () => {
  let calls = 0;
  for (const change of [{ apiSecret: '' }, { pfId: ' ' }, { templateId: null }, { to: 'x' },
    { variables: { '#{수량}': 12 } }, { variables: { name: 'value' } }]) {
    const result = await sendAlimtalk({ ...params, ...change }, async () => { calls += 1; });
    assert.equal(result.status, 'rejected');
  }
  assert.equal(calls, 0);
});

test('rejects registration failures inside HTTP 200 without copying PII or provider text', async () => {
  const failure = { statusCode: '3040', to: params.to, statusMessage: params.apiSecret };
  assert.deepEqual(await sendAlimtalk(params, respond({ failedMessageList: [failure] })),
    { status: 'rejected', code: '3040' });
  for (const patch of [
    { groupInfo: { status: 'FAILED' } },
    { groupInfo: { count: { registeredFailed: 1 } } },
    { messageList: [{ statusCode: '1010' }] },
  ]) {
    const result = await sendAlimtalk(params, respond({ ...accepted, ...patch }));
    assert.equal(result.status, 'rejected');
  }
  assert.deepEqual(await sendAlimtalk(params, respond({ message: params.apiSecret }, 401)),
    { status: 'rejected', code: 'HTTP_401' });
});

test('only a rate limit response is safe to retry, never a timeout or ambiguous result', async () => {
  assert.deepEqual(await sendAlimtalk(params, respond({ errorCode: 'TooManyRequests' }, 429)),
    { status: 'retry', code: 'HTTP_429' });
  for (const fetchImpl of [
    respond({}), respond({ ...accepted, messageList: [] }), respond({ ...accepted, errorCode: 'error' }),
    respond({}, 408), respond({}, 429), respond({}, 502), async () => new Response('invalid-json'),
    async () => { throw new Error(params.apiSecret); },
  ]) {
    const result = await sendAlimtalk(params, fetchImpl);
    assert.equal(result.status, 'unknown');
    assert.ok(!JSON.stringify(result).includes(params.apiSecret));
  }
});
