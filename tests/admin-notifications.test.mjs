import { createHmac } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminEmail, createNotificationHandler } from '../api/process-admin-notifications.js';

// Every network request is intercepted. These tests never call an email provider.
const ENV = {
  EMAIL_WEBHOOK_SECRET: 'test-secret-for-notification-worker',
  EMAIL_API_KEY: 're_test_key_never_used_on_network',
  EMAIL_FROM: 'notifications@example.test',
  ADMIN_NOTIFICATION_EMAIL: 'alerts@example.test',
  ADMIN_ORDER_EMAIL: 'legacy-admin@example.test',
  SUPABASE_URL: 'https://database.example.test',
  SUPABASE_ANON_KEY: 'test-public-key'
};
const JOB = {
  id: '6f9a1bd0-821e-4d26-bb00-4c807c162a5d',
  source_id: '123',
  kind: 'inquiry',
  attempts: 1,
  lease_token: 'first-lease',
  payload: {
    id: 123,
    customer_name: '접수 테스트',
    phone: '010-0000-0000',
    email: 'customer@example.test',
    address: '테스트 지역',
    inquiry_type: '견적문의',
    message: '자재는 상담 후 결정',
    total_amount: 0,
    created_at: '2026-12-09T23:00:00Z'
  }
};
const response = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' }
});

function mockNetwork({ jobs = [JOB], provider, complete } = {}) {
  const calls = [];
  return {
    calls,
    fetchImpl: async (url, options) => {
      const call = {
        url,
        body: JSON.parse(options.body),
        headers: options.headers,
        signal: options.signal
      };
      calls.push(call);
      if (url === ENV.SUPABASE_URL + '/rest/v1/rpc/claim_admin_email_notifications') {
        return response(jobs);
      }
      if (url === ENV.SUPABASE_URL + '/rest/v1/rpc/complete_admin_email_notification') {
        return complete ? complete(call) : response({ ok: true, id: call.body.p_id, status: call.body.p_error ? 'pending' : 'sent' });
      }
      if (url === 'https://api.resend.com/emails') {
        return provider ? provider(call) : response({ id: 'provider-message-test' });
      }
      throw new Error('Unexpected outbound URL: ' + url);
    }
  };
}

function signature(seconds = Math.floor(Date.now() / 1000)) {
  return seconds + '.' + createHmac('sha256', ENV.EMAIL_WEBHOOK_SECRET)
    .update('dk-admin-mail:' + seconds).digest('hex');
}

async function invoke(network, {
  method = 'POST',
  headers = { 'x-dk-email-signature': signature() },
  body = {},
  env = ENV
} = {}) {
  const result = { headers: {} };
  const res = {
    setHeader(name, value) { result.headers[name] = value; },
    status(statusCode) { result.statusCode = statusCode; return this; },
    json(value) { result.body = value; return this; }
  };
  await createNotificationHandler({ env, fetchImpl: network.fetchImpl })({ method, headers, body }, res);
  return result;
}

test('zero-price estimate without selected items produces an inquiry email', () => {
  const message = buildAdminEmail(JOB);
  assert.match(message.subject, /신규 견적신청 접수/);
  assert.match(message.text, /견적금액: 상담 후 안내/);
  assert.match(message.text, /자재는 상담 후 결정/);
  assert.match(message.html, /href="https:\/\/dkfloor\.co\.kr\/admin\/inquiries"/);
  assert.doesNotMatch(message.html, /주문금액|주문 자재/);
  assert.doesNotMatch(message.html, /undefined|NaN/);
});

test('quote and consultation links open the saved inquiry in both email formats', () => {
  const id = 'cdb6e4ea-1b9f-4478-9a89-4c38aa96365e';
  const url = 'https://dkfloor.co.kr/admin/inquiries?id=' + id;
  for (const [type, payloadId, sourceId] of [
    ['견적문의', id, undefined],
    ['상담문의', undefined, id]
  ]) {
    const message = buildAdminEmail({
      ...JOB, source_id: sourceId, payload: { ...JOB.payload, inquiry_type: type, id: payloadId }
    });
    assert.ok(message.html.includes('href="' + url + '"'));
    assert.ok(message.text.endsWith(url));
    assert.ok(message.subject.includes(type === '견적문의' ? '신규 견적신청 접수' : '신규 상담문의 접수'));
  }
});

test('stored order fields and item fields are escaped in HTML and subject newlines are removed', () => {
  const message = buildAdminEmail({
    ...JOB,
    kind: 'order',
    payload: {
      order_no: 'DK-TEST\r\nBcc: injected@example.test',
      customer_name: '<script>alert("customer")</script>',
      phone: '010-0000-0000',
      address: '<img src=x onerror=alert(1)>',
      memo: '문의 <b>위험</b> & "문자"',
      total_amount: 10000,
      payment_method: 'bank_transfer',
      status: 'submitted',
      payment_status: 'unpaid',
      items: [{
        product_name: '<svg onload=alert(2)>',
        product_code: '"quoted"',
        quantity: 2,
        unit: '평',
        unit_price: 5000
      }]
    }
  });
  assert.doesNotMatch(message.subject, /[\r\n]/);
  assert.doesNotMatch(message.html, /<script>|<img src=x|<svg onload|<b>위험/);
  assert.match(message.html, /&lt;script&gt;alert\(&quot;customer&quot;\)&lt;\/script&gt;/);
  assert.match(message.html, /&lt;svg onload=alert\(2\)&gt;/);
  assert.match(message.html, /&amp; &quot;문자&quot;/);
  assert.match(message.text, /주문금액: 10,000원/);
  assert.ok(message.text.endsWith('https://dkfloor.co.kr/admin/orders'));
});

test('authorized worker uses persisted queue data and fixed administrator recipient, ignoring request body', async () => {
  const network = mockNetwork();
  const result = await invoke(network, {
    body: {
      kind: 'order',
      to: 'intruder@example.test',
      recipient_email: 'intruder@example.test',
      subject: 'INJECTED_REQUEST_SUBJECT',
      payload: { customer_name: 'INJECTED_REQUEST_CUSTOMER' }
    }
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { success: true, claimed: 1, sent: 1, retrying: 0, failed: 0, unconfirmed: 0 });
  const claimed = network.calls.find(call => call.url.includes('/claim_admin_email_notifications'));
  assert.deepEqual(claimed.body, { p_secret: ENV.EMAIL_WEBHOOK_SECRET, p_limit: 2 });
  const mail = network.calls.find(call => call.url === 'https://api.resend.com/emails');
  assert.deepEqual(mail.body.to, ['alerts@example.test']);
  assert.equal(mail.body.from, 'notifications@example.test');
  assert.match(mail.body.subject, /견적신청/);
  assert.match(mail.body.text, /접수 테스트/);
  assert.doesNotMatch(JSON.stringify(mail.body), /intruder@example\.test|INJECTED_REQUEST/);
  const completed = network.calls.find(call => call.url.includes('/complete_admin_email_notification'));
  assert.equal(completed.body.p_provider_message_id, 'provider-message-test');
  assert.equal(completed.body.p_error, null);
  assert.equal(completed.body.p_lease_token, JOB.lease_token);
});

test('missing, stale, incorrect or repeated webhook signatures fail before any network call', async () => {
  for (const headers of [
    {},
    { 'x-dk-email-signature': signature(Math.floor(Date.now() / 1000) - 600) },
    { 'x-dk-email-signature': Math.floor(Date.now()/1000) + '.' + '0'.repeat(64) },
    { 'x-dk-email-signature': ENV.EMAIL_WEBHOOK_SECRET },
    { 'x-dk-email-signature': 'x'.repeat(ENV.EMAIL_WEBHOOK_SECRET.length) },
    { 'x-dk-email-signature': [ENV.EMAIL_WEBHOOK_SECRET, ENV.EMAIL_WEBHOOK_SECRET] }
  ]) {
    const network = mockNetwork();
    const result = await invoke(network, { headers });
    assert.equal(result.statusCode, 401);
    assert.deepEqual(result.body, { success: false, error: 'unauthorized' });
    assert.equal(network.calls.length, 0);
  }
});

test('unsupported HTTP methods never claim jobs or contact a provider', async () => {
  const network = mockNetwork();
  const result = await invoke(network, { method: 'GET' });
  assert.equal(result.statusCode, 405);
  assert.equal(result.headers.Allow, 'POST');
  assert.equal(network.calls.length, 0);
});

test('provider rejection records a retryable error with the current lease', async () => {
  const network = mockNetwork({ provider: () => response({ error: 'unavailable' }, 503) });
  const result = await invoke(network);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { success: true, claimed: 1, sent: 0, retrying: 1, failed: 0, unconfirmed: 0 });
  const completed = network.calls.find(call => call.url.includes('/complete_admin_email_notification'));
  assert.equal(completed.body.p_id, JOB.id);
  assert.equal(completed.body.p_lease_token, JOB.lease_token);
  assert.equal(completed.body.p_provider_message_id, null);
  assert.equal(completed.body.p_error, 'email_gateway_http_503');
});

test('provider rejection on the last attempt counts as a terminal failure', async () => {
  const network = mockNetwork({
    jobs: [{ ...JOB, attempts: 8 }],
    provider: () => response({ error: 'unavailable' }, 503),
    complete: call => response({ ok: true, id: call.body.p_id, status: 'failed' })
  });
  const result = await invoke(network);
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { success: true, claimed: 1, sent: 0, retrying: 0, failed: 1, unconfirmed: 0 });
});

test('accepted email with failed acknowledgement remains recoverable and reuses its idempotency key', async () => {
  const first = mockNetwork({ complete: () => response({ error: 'database unavailable' }, 503) });
  const firstResult = await invoke(first);
  assert.equal(firstResult.statusCode, 502);
  assert.deepEqual(firstResult.body, { success: false, claimed: 1, sent: 0, retrying: 0, failed: 0, unconfirmed: 1 });
  const firstCompletion = first.calls.find(call => call.url.includes('/complete_admin_email_notification'));
  assert.equal(firstCompletion.body.p_provider_message_id, 'provider-message-test');
  assert.equal(firstCompletion.body.p_error, null);
  // An expired DB lease can be reclaimed without changing the stored message snapshot.
  const second = mockNetwork({ jobs: [{ ...JOB, lease_token: 'reclaimed-lease' }] });
  const secondResult = await invoke(second);
  assert.equal(secondResult.body.sent, 1);
  const firstMail = first.calls.find(call => call.url === 'https://api.resend.com/emails');
  const secondMail = second.calls.find(call => call.url === 'https://api.resend.com/emails');
  assert.equal(firstMail.headers['Idempotency-Key'], 'dk-admin-notification/' + JOB.id);
  assert.equal(secondMail.headers['Idempotency-Key'], firstMail.headers['Idempotency-Key']);
  assert.deepEqual(secondMail.body, firstMail.body);
  assert.equal(first.calls.filter(call => call.url.includes('/complete_admin_email_notification')).length, 1);
});

test('a stale lease acknowledgement object must not count a message as sent', async () => {
  const network = mockNetwork({
    complete: () => response({ ok: false, reason: 'lease_not_current' })
  });
  const result = await invoke(network);
  assert.equal(result.statusCode, 502);
  assert.deepEqual(result.body, { success: false, claimed: 1, sent: 0, retrying: 0, failed: 0, unconfirmed: 1 });
});

test('a lost acknowledgement during a batch does not prevent the next job from completing', async () => {
  const second = { ...JOB, id: '3d2dab78-def9-48fa-bd90-1effe8d1a9fa', lease_token: 'other-lease' };
  const network = mockNetwork({
    jobs: [JOB, second],
    provider: call => call.headers['Idempotency-Key'].endsWith(JOB.id)
      ? response({ error: 'unavailable' }, 503) : response({ id: 'second-provider-message' }),
    complete: call => call.body.p_id === JOB.id
      ? response({ error: 'database unavailable' }, 503)
      : response({ ok: true, id: second.id, status: 'sent' })
  });
  const result = await invoke(network);
  assert.equal(result.statusCode, 502);
  assert.deepEqual(result.body, { success: false, claimed: 2, sent: 1, retrying: 0, failed: 0, unconfirmed: 1 });
});
