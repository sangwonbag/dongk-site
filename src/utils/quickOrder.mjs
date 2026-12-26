// Format only the public material details needed for an inquiry.
// A quote is a separate selection, never a mutation of the purchase cart.
const str = value => ["string", "number"].includes(typeof value) ? String(value).trim() : "";
export const clampQuoteQuantity = value => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(1000, Math.round(n * 100) / 100) || 1 : 1;
};
export function quoteItem(item, quantity) {
  if (!item || !str(item.id ?? item.product_id ?? item.productId)) return null;
  const id = str(item.id ?? item.product_id ?? item.productId);
  return {
    id, product_id: item.product_id ?? item.productId ?? id,
    name: str(item.name || item.product_name || item.title || item.code),
    code: str(item.code || item.product_code), brand: str(item.brand), category: str(item.category),
    spec: str(item.spec || item.specs?.size || item.size_text || item.size),
    thickness: str(item.thickness || item.specs?.thickness),
    unit: str(item.unit) || "개", thumbnail: str(item.thumbnail || item.image || item.cover),
    selectedSize: str(item.selectedSize),
    quantity: clampQuoteQuantity(quantity ?? item.quantity),
    isManualQty: quantity == null ? Boolean(item.isManualQty ?? (item.quantity != null)) : true
  };
}
export function mergeQuoteItems(existing, incoming) {
  const list = [...existing];
  for (const candidate of incoming || []) {
    if (!candidate) continue;
    const item = quoteItem(candidate);
    if (item && !list.some(prev => prev.id === item.id)) list.push(item);
  }
  return list;
}
export function seedQuoteItems(state, cart) {
  const selected = state?.selectedProduct || state?.selectedMaterial;
  const source = Array.isArray(state?.quoteItems) ? state.quoteItems
    : state?.fromCart ? (state.cartItems || cart || []) : selected ? [selected] : [];
  return mergeQuoteItems([], source);
}
export function quotePayloadItems(items) {
  return items.map(item => ({
    product_id: item.product_id ?? item.id,
    product_name: item.name, code: item.code || null, product_code: item.code || null,
    category: item.category || null, brand: item.brand || null,
    spec: [...new Set([item.selectedSize, item.spec].filter(Boolean))].join(" · ") || null,
    quantity: clampQuoteQuantity(item.quantity), unit: item.unit || "개",
    // The existing inquiry service intentionally does not save prices.
    unit_price: 0, supply_amount: 0
  }));
}
export function receiverForDelivery(customer, pickup, officeAddress) {
  return pickup ? { ...customer, address: officeAddress, address_detail: "" } : { ...customer };
}
export function checkoutFieldError(customer, pickup, agreeOrderTerms, agreeDeliveryPrivacy) {
  if (!str(customer.name)) return { id: "customer_name", message: "받는 사람 이름을 입력해 주세요." };
  if (str(customer.phone).replace(/\D/g, "").length < 10) return { id: "customer_phone", message: "연락처는 숫자 10자리 이상 입력해 주세요." };
  if (!pickup && !str(customer.address)) return { id: "customer_address", message: "배송주소를 입력해 주세요." };
  if (str(customer.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(customer.email))) return { id: "customer_email", message: "올바른 이메일 주소를 입력해 주세요." };
  if (!agreeOrderTerms) return { id: "checkout-agree-terms", message: "구매 조건과 환불·교환 정책 확인에 동의해 주세요." };
  if (!agreeDeliveryPrivacy) return { id: "checkout-agree-privacy", message: "배송 위탁 및 개인정보 제공에 동의해 주세요." };
  return null;
}
export function isUncertainOrderError(error) {
  const message = String(error?.message || error || "");
  return /타임아웃|시간이 초과|시간 초과|결과가 없습니다|failed to fetch|network|timed?\s*out|timeout|connection|네트워크|응답|연결/i.test(message);
}
export const ORDER_ATTEMPT_KEY = "dk:checkout:pending-request:v1";
export function getPendingAttempt(storage, userId) {
  if (!userId) return false;
  try { return JSON.parse(storage.getItem(ORDER_ATTEMPT_KEY) || "null")?.userId === String(userId); }
  catch { return false; }
}
export function setPendingAttempt(storage, userId) {
  try { if (userId) storage.setItem(ORDER_ATTEMPT_KEY, JSON.stringify({ userId: String(userId) })); } catch { /* storage unavailable */ }
}
export function clearPendingAttempt(storage, userId) {
  try { if (getPendingAttempt(storage, userId)) storage.removeItem(ORDER_ATTEMPT_KEY); } catch { /* storage unavailable */ }
}
export function paymentState(status, storePayment = false) {
  const value = str(status);
  if (["paid", "입금완료"].includes(value)) return { paid: true, label: "입금완료", pending: false };
  if (["partial", "부분입금"].includes(value)) return { paid: false, label: "부분입금", pending: false };
  if (["refunded", "환불"].includes(value)) return { paid: false, label: "환불", pending: false };
  return ["unpaid", "미입금", "입금대기"].includes(value)
    ? { paid: false, label: storePayment ? "방문결제 대기" : "입금대기", pending: true }
    : { paid: false, label: value || "상태 확인 필요", pending: false };
}
