import { createHmac, randomBytes } from 'node:crypto';

const ENDPOINT = 'https://api.solapi.com/messages/v4/send-many/detail';
const ACCEPTED_CODES = new Set(['2000', '3000', '4000']);

function authorization(apiKey, apiSecret) {
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString('hex');
  const signature = createHmac('sha256', apiSecret).update(date + salt).digest('hex');
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${signature}`;
}

// Never log or forward raw response text. Errors may echo phone numbers and message content.
function resultFor(httpStatus, data) {
  const httpCode = `HTTP_${httpStatus}`;
  const { groupInfo, failedMessageList, messageList, errorCode } = data ?? {};
  if (httpStatus === 429 && errorCode === 'TooManyRequests' && !groupInfo && !messageList) {
    return { status: 'retry', code: httpCode };
  }
  if (httpStatus < 200 || httpStatus >= 300) {
    const rejected = httpStatus >= 400 && httpStatus < 500 && ![408, 429].includes(httpStatus);
    return { status: rejected ? 'rejected' : 'unknown', code: httpCode };
  }

  const count = groupInfo?.count;
  const failure = failedMessageList?.[0];
  if (failure || count?.registeredFailed > 0 || count?.sentFailed > 0 ||
      ['FAILED', 'DELETED'].includes(groupInfo?.status)) {
    const code = /^\d{4}$/.test(failure?.statusCode) ? String(failure.statusCode) : 'SOLAPI_FAILED';
    return { status: 'rejected', code };
  }
  // A successful HTTP response alone does not establish that this message was registered.
  const item = messageList?.[0];
  const code = String(item?.statusCode);
  if (errorCode || !Array.isArray(failedMessageList) || count?.registeredSuccess !== 1 ||
      !Array.isArray(messageList) || messageList.length !== 1 || !/^\d{4}$/.test(code)) {
    return { status: 'unknown', code: 'UNCONFIRMED' };
  }
  if (!ACCEPTED_CODES.has(code)) return { status: 'rejected', code };
  const result = { status: 'accepted', code };
  if (typeof item.messageId === 'string' && /^M[A-Za-z0-9_-]{1,99}$/.test(item.messageId)) {
    result.messageId = item.messageId;
  }
  return result;
}

/** Submit one ATA only. "accepted" means provider registration, not guaranteed delivery. */
export async function sendAlimtalk({
  apiKey, apiSecret, pfId, templateId, to, variables = {}, from, requestId,
}, fetchImpl = globalThis.fetch) {
  if (![apiKey, apiSecret, pfId, templateId].every(v => typeof v === 'string' && v.trim())) {
    return { status: 'rejected', code: 'INVALID_CONFIG' };
  }
  if (typeof to !== 'string' || !/^010\d{8}$/.test(to) || (from && !/^\d{8,12}$/.test(from))) {
    return { status: 'rejected', code: 'INVALID_PHONE' };
  }
  if (!variables || typeof variables !== 'object' || Array.isArray(variables) ||
      Object.entries(variables).some(([k, v]) => !/^#\{[^{}\r\n]+\}$/.test(k) || typeof v !== 'string')) {
    return { status: 'rejected', code: 'INVALID_VARIABLES' };
  }
  const message = {
    type: 'ATA',
    to,
    kakaoOptions: { pfId, templateId, variables, disableSms: true },
  };
  if (from) message.from = from;
  // customFields provides correlation only. SOLAPI does not document cross-request deduplication.
  if (requestId) message.customFields = { requestId };
  try {
    const response = await fetchImpl(ENDPOINT, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { Authorization: authorization(apiKey, apiSecret), 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [message], strict: true, showMessageList: true }),
    });
    return resultFor(response.status, await response.json().catch(() => null));
  } catch {
    // The provider may have accepted this request before a disconnect. Do not replay it.
    return { status: 'unknown', code: 'NETWORK_ERROR' };
  }
}
