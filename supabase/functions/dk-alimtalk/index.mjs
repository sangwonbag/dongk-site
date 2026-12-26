import { sendAlimtalk } from './solapi-alimtalk.mjs';

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const templates = ['QUOTE_CUSTOMER', 'QUOTE_ADMIN', 'PAID_CUSTOMER', 'PAID_ADMIN'];

function config(get) {
  const read = name => get(name)?.trim();
  const ids = Object.fromEntries(templates.map(key => [key, read('SOLAPI_' + key)]));
  const apiKey = read('SOLAPI_API_KEY');
  const apiSecret = read('SOLAPI_API_SECRET');
  const pfId = read('SOLAPI_PF_ID');
  if (!apiKey || !apiSecret || !pfId || !Object.values(ids).every(Boolean) ||
      new Set(Object.values(ids)).size !== templates.length) return null;
  return { ids, apiKey, apiSecret, pfId };
}

// Only the database selects a recipient. Never forward a customer-supplied inquiry,
// an address, a full name, or a URL from the request. Button URLs are in the templates.
export function buildMessage(job, settings) {
  if (!UUID.test(job.id) || !UUID.test(job.source_id) ||
      !['admin', 'customer'].includes(job.audience) ||
      !['quote', 'paid'].includes(job.kind) || !/^010\d{8}$/.test(job.mobile)) return null;

  const { ids, apiKey, apiSecret, pfId } = settings;
  const templateId = ids[(job.kind + '_' + job.audience).toUpperCase()];
  const variables = {};
  if (job.kind === 'quote') {
    variables['#{접수번호}'] = 'EST-' + job.source_id.slice(0, 8).toUpperCase();
  } else {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(job.order_no || '') ||
        !Number.isSafeInteger(job.amount) || job.amount <= 0) return null;
    variables['#{주문번호}'] = job.order_no;
    variables['#{결제금액}'] = job.amount.toLocaleString('ko-KR');
  }
  if (job.audience === 'admin') variables['#{상세ID}'] = job.source_id;
  return { apiKey, apiSecret, pfId, templateId, variables, to: job.mobile, requestId: job.id };
}

async function rpc(get, fetchImpl, name, args) {
  const url = get('SUPABASE_URL');
  const key = get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('db_config');
  const response = await fetchImpl(url + '/rest/v1/rpc/' + name, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + key },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error('db_request');
  return response.json();
}

export function createHandler(get, fetchImpl = globalThis.fetch) {
  return async request => {
    const reply = (status, result) => Response.json(result, {
      status, headers: { 'Cache-Control': 'no-store' },
    });
    if (request.method !== 'POST') return reply(405, { error: 'method' });
    // Only a single-use, short-lived dispatch token minted by Postgres may claim
    // a batch. No payload, destination or template is read from the HTTP body.
    const token = request.headers.get('x-dk-alimtalk-token');
    if (!/^[a-f0-9]{64}$/.test(token || '')) return reply(401, { error: 'unauthorized' });
    const settings = config(get);
    if (!settings) return reply(503, { error: 'not_configured' });

    let jobs;
    try {
      jobs = await rpc(get, fetchImpl, 'dk_claim_alimtalk', { p_token: token });
      if (jobs === null) return reply(401, { error: 'unauthorized' });
      if (!Array.isArray(jobs)) throw new Error('invalid_batch');
    } catch {
      return reply(503, { error: 'queue_unavailable' });
    }
    if (!jobs.length) return reply(200, { processed: 0 });

    const results = await Promise.all(jobs.map(async job => {
      const message = buildMessage(job, settings);
      const result = message ? await sendAlimtalk(message, fetchImpl)
        : { status: 'rejected', code: 'INVALID_JOB' };
      return { id: job.id, lease: job.lease, ...result };
    }));
    try {
      const count = await rpc(get, fetchImpl, 'dk_complete_alimtalk', { p_results: results });
      if (count !== results.length) throw new Error('stale_lease');
    } catch {
      // An interrupted send or acknowledgement is held for reconciliation, never replayed.
      return reply(502, { error: 'unconfirmed' });
    }
    return reply(200, { processed: results.length });
  };
}

if (typeof Deno !== 'undefined') {
  Deno.serve(createHandler(name => Deno.env.get(name)));
}
