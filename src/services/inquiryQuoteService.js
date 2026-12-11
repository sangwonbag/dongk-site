import { createClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient.js';

// Keep the operator session separate from the storefront customer login.
const key = 'dk_quote_ops_v1';
let operator;
function operatorClient() {
  if (!operator) {
    operator = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: { storage: window.sessionStorage, storageKey: key, detectSessionInUrl: false }
    });
  }
  return operator;
}

export async function closeQuoteSession() {
  const session = operator;
  operator = undefined;
  if (session) {
    await session.auth.stopAutoRefresh();
    await session.auth.signOut({ scope: 'local' }).catch(() => {});
  }
  window.sessionStorage.removeItem(key);
}

async function fetchRecord(client, id) {
  const { data, error } = await client.rpc('dk_list_inquiry_quotes');
  if (error) throw error;
  return { client, separateSession: client !== supabase, record: data.find(q => q.inquiry_id === id) };
}

export async function connectQuote(id, credentials) {
  if (credentials) {
    const client = operatorClient();
    const { error } = await client.auth.signInWithPassword(credentials);
    if (error) throw new Error('LOGIN_FAILED');
    try {
      return await fetchRecord(client, id);
    } catch (error) {
      await closeQuoteSession();
      throw error;
    }
  }
  if (window.sessionStorage.getItem(key)) {
    const client = operatorClient();
    if ((await client.auth.getSession()).data.session) return fetchRecord(client, id);
  }
  if ((await supabase.auth.getSession()).data.session) {
    try { return await fetchRecord(supabase, id); }
    catch (error) { if (error.code !== '42501') throw error; }
  }
  return null;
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
