import { supabase } from '../lib/supabaseClient.js';
import { getCurrentUser } from '../lib/auth.js';
import { verifyOperator } from './inquiryQuoteService.js';

export async function requireCustomerOrderIdentity() {
  const local = getCurrentUser();
  if (!supabase || !local?.isLoggedIn || local.inquiryOperator) {
    throw new Error('주문을 이용하려면 이메일 또는 카카오 서버 인증 계정으로 로그인해 주세요.');
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user || data.user.is_anonymous || data.user.id !== local.id) {
    throw new Error('안전한 주문 이용을 위해 이메일 또는 카카오 계정으로 다시 로그인해 주세요. 기존 주문 소유권 확인이 필요하면 고객센터에 문의해 주세요.');
  }
  return data.user.id;
}

export async function requireVerifiedOrderAdmin() {
  const local = getCurrentUser();
  if (!local?.isLoggedIn || !local.inquiryOperator || !local.id) {
    throw new Error('주문 관리는 등록된 관리자 이메일 계정으로 로그인해야 합니다.');
  }
  const client = await verifyOperator(undefined, local.id);
  if (!client) throw new Error('관리자 인증 세션이 만료되었습니다. 다시 로그인해 주세요.');
  return client;
}
