import { createHmac, timingSafeEqual } from 'node:crypto';

export const config = { maxDuration: 60 };

const SITE_URL = 'https://dkfloor.co.kr';
const INQUIRY_ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const cleanSubject = (value) => String(value ?? '').replace(/[\r\n]/g, ' ').slice(0, 100);
const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toLocaleString('ko-KR') : '-';
};
const displayDate = (value) => {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime())
    ? date.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '-';
};
const labels = {
  submitted: '접수완료', confirmed: '확인완료', preparing: '상품 준비',
  shipped: '출고완료', delivered: '배송완료', completed: '완료',
  unpaid: '미입금', paid: '입금완료', partial: '일부 입금',
  bank_transfer: '계좌이체', store_payment: '동경바닥재 방문결제'
};

/** The payload comes only from the secret-protected database outbox RPC. */
export function buildAdminEmail(job) {
  const data = job.payload || {};
  const isOrder = job.kind === 'order';
  if (!isOrder && job.kind !== 'inquiry') throw new Error('unsupported_notification_kind');

  const isEstimate = !isOrder && /견적/.test(data.inquiry_type || '');
  const category = isOrder ? '자재 주문' : isEstimate ? '견적신청' : '상담문의';
  const reference = isOrder
    ? data.order_no || data.order_number || job.source_id
    : (isEstimate ? 'EST-' : 'INQ-') + String(data.id || job.source_id || '').padStart(6, '0');
  const customer = data.customer_name || data.name || '-';
  const received = category + (category === '상담문의' ? '가' : '이') + ' 접수되었습니다';
  const heading = '[동경바닥재] 신규 ' + category + ' 접수 - ' + cleanSubject(reference);
  const inquiryId = [data.id, job.source_id].find(value => INQUIRY_ID.test(String(value)));
  const url = SITE_URL + (isOrder ? '/admin/orders' : '/admin/inquiries' +
    (inquiryId ? '?id=' + encodeURIComponent(inquiryId) : ''));
  const address = [data.address, data.address_detail].filter(Boolean).join(' ') || '-';
  const rows = [
    ['접수번호', reference], ['접수일시', displayDate(data.created_at)],
    ['고객명 / 상호', customer + (data.company_name ? ' (' + data.company_name + ')' : '')],
    ['연락처', data.phone || data.customer_phone || '-'],
    ['이메일', data.email || data.customer_email || '-'],
    [isOrder ? '배송지' : '현장 주소', address]
  ];
  if (isOrder) {
    const visitPayment = /결제방식:.*방문결제/.test(data.memo || '');
    rows.push(
      ['주문금액', number(data.total_amount ?? 0) + '원'],
      ['결제방식', visitPayment ? '동경바닥재 방문결제' : labels[data.payment_method] || data.payment_method || '-'],
      ['결제상태', labels[data.payment_status] || data.payment_status || '-'],
      ['주문상태', labels[data.status] || data.status || '-']
    );
    if (data.delivery_request_date) rows.push(['희망배송일', data.delivery_request_date]);
  } else {
    rows.push(['문의유형', data.inquiry_type || '상담문의'], ['면적', data.area || '-']);
    if (isEstimate) rows.push(['견적금액', '상담 후 안내']);
  }
  // Hide the machine-readable shipping snapshot; retain the human-readable delivery notes.
  const memo = String(isOrder ? data.memo || '' : data.message || '')
    .replace(/^\[동경배송그룹:v1\].*$/gm, '').trim();
  if (memo) rows.push([isOrder ? '주문 요청사항' : '문의 내용', memo]);
  const items = isOrder && Array.isArray(data.items) ? data.items : [];
  const itemLines = items.map(item =>
    [item.brand, item.product_name, item.product_code ? '(' + item.product_code + ')' : '',
      item.spec || item.specification, number(item.quantity ?? 0) + (item.unit || '개'),
      '단가 ' + number(item.unit_price ?? 0) + '원'].filter(Boolean).join(' / ')
  );
  const text = received + '.\n\n' +
    rows.map(([label, value]) => label + ': ' + String(value)).join('\n') +
    (itemLines.length ? '\n\n주문 자재\n' + itemLines.join('\n') : '') +
    '\n\n관리자에서 확인: ' + url;
  const table = rows.map(([label, value]) =>
    '<tr><th style="text-align:left;vertical-align:top;width:110px;padding:10px;border-bottom:1px solid #eee;color:#61716a">' +
    escapeHtml(label) + '</th><td style="padding:10px;border-bottom:1px solid #eee;white-space:pre-wrap;word-break:break-word">' +
    escapeHtml(value) + '</td></tr>'
  ).join('');
  const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:20px;background:#f5f7f5;font-family:Arial,sans-serif;color:#1b2822">' +
    '<div style="max-width:660px;margin:auto;background:white;padding:24px;border-radius:12px">' +
    '<h1 style="font-size:22px;color:#0a4c37;margin-top:0">새 ' + escapeHtml(received) + '</h1>' +
    '<table style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.6">' + table + '</table>' +
    (itemLines.length ? '<h2 style="font-size:17px;margin-top:24px">주문 자재</h2><ul>' +
      itemLines.map(item => '<li style="padding:6px 0">' + escapeHtml(item) + '</li>').join('') + '</ul>' : '') +
    '<p style="margin-top:28px"><a href="' + url + '" style="display:inline-block;background:#0a4c37;color:white;padding:14px 20px;border-radius:8px;text-decoration:none">관리자에서 접수 내용 확인</a></p>' +
    '<p style="font-size:12px;color:#718078">동경바닥재 사이트에 저장된 접수 내용을 자동으로 알려드립니다.</p></div></body></html>';
  return { subject: heading, text, html };
}

function authorized(request, secret) {
  const supplied = request.headers?.['x-dk-email-signature'];
  if (typeof supplied !== 'string' || !secret) return false;
  const match = /^(\d{10})\.([a-f0-9]{64})$/.exec(supplied);
  if (!match || Math.abs(Date.now() / 1000 - Number(match[1])) > 300) return false;
  const expected = createHmac('sha256', secret).update('dk-admin-mail:' + match[1]).digest();
  return timingSafeEqual(expected, Buffer.from(match[2], 'hex'));
}

async function rpc(name, args, env, fetchImpl) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const key = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('database_configuration_missing');
  const headers = { 'Content-Type': 'application/json', apikey: key };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  const response = await fetchImpl(url + '/rest/v1/rpc/' + name, {
    method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('database_' + name + '_http_' + response.status);
  if (response.status === 204) return null;
  return response.json();
}

async function deliver(job, env, fetchImpl) {
  const message = buildAdminEmail(job);
  const recipient = (env.ADMIN_NOTIFICATION_EMAIL || env.ADMIN_ORDER_EMAIL || '').trim();
  const from = (env.EMAIL_FROM || 'onboarding@resend.dev').trim();
  const isSendGrid = env.EMAIL_API_KEY.startsWith('SG.');
  const headers = { Authorization: 'Bearer ' + env.EMAIL_API_KEY, 'Content-Type': 'application/json' };
  if (!isSendGrid) headers['Idempotency-Key'] = 'dk-admin-notification/' + job.id;
  const body = isSendGrid
    ? {
      personalizations: [{ to: [{ email: recipient }] }],
      from: { email: from, name: '동경바닥재' }, subject: message.subject,
      content: [{ type: 'text/plain', value: message.text }, { type: 'text/html', value: message.html }]
    }
    : { from, to: [recipient], ...message };
  const response = await fetchImpl(isSendGrid ? 'https://api.sendgrid.com/v3/mail/send' : 'https://api.resend.com/emails', {
    method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('email_gateway_http_' + response.status);
  if (isSendGrid) return response.headers.get('x-message-id') || 'accepted-' + job.id;
  const result = await response.json();
  if (!result.id) throw new Error('email_gateway_missing_message_id');
  return result.id;
}

/** Dependencies are injectable so failure/retry behavior can be tested without sending mail. */
export function createNotificationHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ success: false, error: 'method_not_allowed' });
    }
    if (!authorized(req, env.EMAIL_WEBHOOK_SECRET)) {
      return res.status(401).json({ success: false, error: 'unauthorized' });
    }
    const recipient = env.ADMIN_NOTIFICATION_EMAIL || env.ADMIN_ORDER_EMAIL;
    if (!env.EMAIL_API_KEY || !recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())) {
      return res.status(503).json({ success: false, error: 'email_configuration_missing' });
    }

    let jobs;
    try {
      jobs = await rpc('claim_admin_email_notifications', { p_secret: env.EMAIL_WEBHOOK_SECRET, p_limit: 2 }, env, fetchImpl);
      if (!Array.isArray(jobs)) throw new Error('invalid_queue_response');
    } catch (error) {
      console.error('[AdminNotification] Queue claim failed:', error.message);
      return res.status(502).json({ success: false, error: 'queue_unavailable' });
    }

    const outcomes = { sent: 0, retrying: 0, failed: 0, unconfirmed: 0 };
    for (const job of jobs) {
      let providerMessageId = null;
      let deliveryError = null;
      try {
        providerMessageId = await deliver(job, env, fetchImpl);
      } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
          deliveryError = 'email_gateway_timeout';
        } else if (/^email_gateway_(http_[0-9]{3}|missing_message_id)$/.test(error?.message || '')) {
          deliveryError = error.message;
        } else {
          deliveryError = 'email_gateway_request_error';
        }
      }
      const logContext = { queueId: job.id, kind: job.kind, attempt: job.attempts };
      try {
        const completed = await rpc('complete_admin_email_notification', {
          p_secret: env.EMAIL_WEBHOOK_SECRET, p_id: job.id, p_lease_token: job.lease_token,
          p_provider_message_id: providerMessageId, p_error: deliveryError
        }, env, fetchImpl);
        if (completed?.ok !== true) throw new Error('queue_lease_lost');
        if (!deliveryError && completed.status === 'sent') {
          outcomes.sent += 1;
          console.info('[AdminNotification] Job sent:', logContext);
        } else if (deliveryError && completed.status === 'pending') {
          outcomes.retrying += 1;
          console.warn('[AdminNotification] Job retry scheduled:', { ...logContext, deliveryError });
        } else if (deliveryError && completed.status === 'failed') {
          outcomes.failed += 1;
          console.error('[AdminNotification] Job failed:', { ...logContext, deliveryError });
        } else {
          throw new Error('unexpected_queue_completion_status');
        }
      } catch (error) {
        // Leave the lease recoverable. The persisted payload and Resend idempotency key
        // prevent another message when delivery succeeded but this acknowledgement failed.
        outcomes.unconfirmed += 1;
        const errorCode = error?.message || '';
        const knownError = /^(queue_lease_lost|unexpected_queue_completion_status|database_complete_admin_email_notification_http_[0-9]{3})$/;
        console.error('[AdminNotification] Queue acknowledgement failed:', {
          ...logContext, providerAccepted: Boolean(providerMessageId),
          deliveryError, errorCode: knownError.test(errorCode) ? errorCode : 'queue_completion_error'
        });
      }
    }
    const result = { claimed: jobs.length, ...outcomes };
    console.info('[AdminNotification] Batch finished:', result);
    const success = outcomes.unconfirmed === 0;
    return res.status(success ? 200 : 502).json({ success, ...result });
  };
}

export default createNotificationHandler();
