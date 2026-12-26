import { supabase } from "../lib/supabaseClient.js";
import { getCurrentUser } from "../lib/auth.js";
import { trafficInsertFields } from "../lib/analytics.js";
import { requireCustomerOrderIdentity } from "./orderAccess.js";

const errors = {
  ORDER_OWNER_MISMATCH: "계정이 바뀌었습니다. 내 견적을 다시 열어 주세요.",
  ORDER_CUSTOMER_AUTH_REQUIRED: "이메일 또는 카카오 고객 계정으로 다시 로그인해 주세요.",
  QUOTE_NOT_FOUND: "내 계정에서 이 견적을 찾을 수 없습니다.",
  QUOTE_ALREADY_CONVERTED: "이미 주문으로 전환된 견적입니다. 주문내역을 확인해 주세요.",
  QUOTE_NOT_READY: "담당자가 견적을 준비하고 있습니다.",
  QUOTE_REVISION_CONFLICT: "견적이 수정되었습니다. 새 견적과 금액을 확인해 주세요.",
  QUOTE_UNAVAILABLE: "만료되었거나 공개가 중단된 견적입니다. 내 견적을 다시 확인해 주세요.",
  QUOTE_LINK_INVALID: "이미 연결되었거나 연결 기한이 지난 문의입니다. 내 견적을 확인해 주세요.",
  INVALID_QUOTE_CONFIRMATION: "견적의 금액과 현장 주소, 필수 동의를 다시 확인해 주세요.",
  INVALID_ORDER_CUSTOMER: "받는 분의 이름, 연락처와 주소를 확인해 주세요."
};
function issue(error) {
  const known = errors[error?.message];
  const e = new Error(known || (error?.code === "42501" ? "계정과 사업자등록증 확인 상태를 확인해 주세요." : "처리 결과를 확인할 수 없습니다. 내 견적을 다시 열어 확인해 주세요."));
  e.code = known ? error.message : error?.code;
  return e;
}
async function owner(expected) {
  const uid = await requireCustomerOrderIdentity();
  if (expected && expected !== uid) throw issue({message:"ORDER_OWNER_MISMATCH"});
  return uid;
}
async function rpc(name, args) {
  if (!supabase) throw issue();
  const {data, error} = await supabase.rpc(name, args);
  if (error || data == null) throw issue(error);
  return data;
}
export async function submitStoreQuote(row) {
  // Keep inquiries available to guests and legacy profiles without a customer session.
  const local = getCurrentUser();
  let uid = null;
  if (local?.isLoggedIn && !local.legacyCustomer && !local.inquiryOperator && !["admin","staff"].includes(local.role)) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user?.id === local.id && !data.session.user.is_anonymous) uid = local.id;
  }
  const request = {...row, ...trafficInsertFields()};
  let result;
  try {
    result = await rpc("dk_submit_quote_request", {p_request: request, p_customer: uid});
  } catch (error) {
    // Only this explicit pre-insert rejection is safe to retry as a guest.
    if (!uid || error.code !== "ORDER_CUSTOMER_AUTH_REQUIRED") throw error;
    result = await rpc("dk_submit_quote_request", {p_request: request, p_customer: null});
  }
  if (!result.id) throw issue();
  return { ...result, estimate_no: 'EST-' + result.id.slice(0,8).toUpperCase() };
}
export async function attachMyQuote(id, receipt, expected) {
  const uid = await owner(expected);
  return rpc("dk_attach_my_quote", {p_inquiry_id:id,p_receipt:receipt,p_customer:uid});
}
async function list(id, expected) {
  const uid = await owner(expected);
  const rows = await rpc("dk_my_store_quotes", {p_customer:uid,p_inquiry_id:id});
  if (!Array.isArray(rows) || getCurrentUser()?.id !== uid) throw issue({message:"ORDER_OWNER_MISMATCH"});
  return rows;
}
export const getMyQuotes = expected => list(null, expected);
export async function getMyQuote(id, expected) {
  if (!id) throw issue({message:"QUOTE_NOT_FOUND"});
  const rows = await list(id, expected);
  return rows.find(row => row.inquiry_id === id) || null;
}
export async function checkoutConfirmedQuote(quote, expected, form) {
  const uid = await owner(expected);
  const result = await rpc("dk_checkout_store_quote", {
    p_inquiry_id:quote.inquiry_id, p_revision:quote.revision, p_customer:uid,
    p_form:{ ...form, expectedTotal:quote.totals.total, quotedAddress:quote.address, ...trafficInsertFields() }
  });
  if (!result.id || result.user_id !== uid || getCurrentUser()?.id !== uid) throw issue({message:"ORDER_OWNER_MISMATCH"});
  return result;
}
