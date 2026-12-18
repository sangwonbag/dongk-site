import { createClient } from '@supabase/supabase-js';

// Share the administrator login across site pages and tabs, separately from customer sessions.
const key = 'dk_admin_session_v1';
let operator;
function operatorClient() {
  if (!operator) {
    operator = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: { storage: window.localStorage, storageKey: key, detectSessionInUrl: false }
    });
  }
  return operator;
}

export function hasOperatorSession() {
  return Boolean(window.localStorage.getItem(key));
}

export async function closeQuoteSession() {
  if (!operator && !hasOperatorSession()) return;
  const client = operatorClient();
  try {
    await client.auth.signOut({ scope: 'local' });
  } finally {
    // Lock the tab even when the network is unavailable during sign-out.
    window.localStorage.removeItem(key);
  }
}

// A session only identifies a user. The server checks the active session,
// verified email and current administrator membership before any inbox query.
export async function verifyOperator(credentials, expectedId) {
  if (!credentials && !hasOperatorSession()) return null;
  const client = operatorClient();
  if (credentials) {
    const { error } = await client.auth.signInWithPassword(credentials);
    if (error) throw new Error('LOGIN_FAILED');
  }
  const { data: session } = await client.auth.getSession();
  if (!session.session || (expectedId && session.session.user.id !== expectedId)) return null;
  const { data, error } = await client.rpc('dk_has_inquiry_access');
  if (error) throw error;
  if (data !== true) {
    await closeQuoteSession().catch(() => {});
    throw new Error('QUOTE_ADMIN_REQUIRED');
  }
  return client;
}

export async function fetchQuote(client, id) {
  const { data, error } = await client.rpc('dk_list_inquiry_quotes');
  if (error) throw error;
  return data.find(q => q.inquiry_id === id) || null;
}

export function quoteError(error) {
  const messages = {
    LOGIN_FAILED: '통합관리 계정의 이메일과 비밀번호를 확인해 주세요.',
    QUOTE_ADMIN_REQUIRED: '통합관리 관리자 권한이 필요합니다.',
    QUOTE_REVISION_CONFLICT: '다른 화면에서 견적이 변경됐습니다. 내용을 복사한 뒤 문의를 다시 열어 주세요.',
    QUOTE_APPROVAL_REQUIRED: '고객의 승인을 먼저 기록해 주세요.',
    CUSTOMER_DETAILS_REQUIRED: '주문 전환에는 고객명과 전화번호, 주소가 모두 필요합니다.',
    INQUIRY_CANCELLED: '취소된 문의입니다. 먼저 상담 상태를 확인해 주세요.',
    MATERIAL_ITEMS_REQUIRED: '자재 주문에는 품목이 한 개 이상 필요합니다.',
    INVALID_QUOTE_ITEM: '자재의 품명과 수량을 확인해 주세요.',
    INVALID_QUOTE_AMOUNT: '수량은 소수 둘째 자리까지 입력하세요. 수량과 금액 범위를 확인해 주세요.',
    INVALID_QUOTE_TOTAL: '견적 합계가 0원보다 커야 합니다. 금액과 할인을 확인해 주세요.'
  };
  return messages[error.message] || '견적을 처리하지 못했습니다. 연결 상태와 관리자 인증을 확인해 주세요.';
}
