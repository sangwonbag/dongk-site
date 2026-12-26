// The administrator only needs to know whether this inquiry has a verified
// customer. Never infer ownership from a name, telephone number or email.
export async function readPublication(client, inquiryId) {
  const { data, error } = await client.rpc('dk_inquiry_checkout_status', { p_inquiry_id: inquiryId });
  if (error) throw error;
  if (typeof data?.customer_linked !== 'boolean' || typeof data?.checkout_available !== 'boolean' ||
    (data.checkout_available && !data.customer_linked)) throw new Error('INVALID_PUBLICATION_STATUS');
  return {
    linked: data.customer_linked,
    available: data.checkout_available,
    reason: typeof data.checkout_reason === 'string' ? data.checkout_reason.trim() : ''
  };
}

export function publicationError(quote, total, now = new Date()) {
  if (quote.items.some(item => !item.name.trim() || item.quantity <= 0)) return '품명과 수량을 확인해 주세요.';
  if (quote.items.some(item => Number(item.quantity.toFixed(2)) !== item.quantity)) {
    return '수량은 소수 둘째 자리까지만 입력해 주세요.';
  }
  if (!Number.isSafeInteger(total) || total <= 0) return '견적 합계가 0원보다 커야 합니다.';
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now);
  if (quote.validUntil && quote.validUntil < today) return '유효기한이 지났습니다. 날짜를 변경해 주세요.';
  return '';
}
