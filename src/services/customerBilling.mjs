// Never infer the buyer's balance from a missing admin memo or a cached receipt.
const money = value => Number.isSafeInteger(value) && value >= 0;
const active = new Set(["submitted","confirmed","preparing","delivering","installed","접수완료","확인중","준비중","출고/배송중","시공중/시공완료"]);
const fields = ["final_billing_amount","total_paid_amount","outstanding_balance","extra_charge_amount","extra_discount_amount"];

export function customerOrder(raw, mapped) {
  // The legacy mapper also serves admins and maps unsupported card orders to bank transfer.
  const method = ["bank_transfer","계좌이체","store_payment","동경바닥재 방문결제"].includes(raw.payment_method)
    ? mapped.payment_method : "결제 수단 확인 필요";
  const row = { ...mapped, payment_method: method, billing_verified: raw.billing_verified === true };
  for (const key of fields) row[key] = raw[key] ?? null;
  return row;
}

export const won = amount => money(amount) ? amount.toLocaleString("ko-KR") + "원" : "확인 필요";

export function billingView(order) {
  const { status, payment_status: state, payment_method: method, total_amount: base,
    final_billing_amount: total, total_paid_amount: paid, outstanding_balance: due,
    extra_charge_amount: extra, extra_discount_amount: discount } = order;
  const canceled = ["cancelled","canceled","취소","주문취소","취소완료"].includes(status);
  const refunded = ["refunded","환불","환불완료"].includes(state);
  if (canceled || refunded) return { closed: true, label: refunded ? "환불" : "주문 취소" };
  const settled = ["paid","입금완료"].includes(state);
  const partial = ["partial","부분입금"].includes(state);
  const unpaid = ["unpaid","미입금","입금대기"].includes(state);
  const bank = ["bank_transfer","계좌이체"].includes(method);
  const store = ["store_payment","동경바닥재 방문결제"].includes(method);
  const verified = order.billing_verified === true && [base,total,paid,due,extra,discount].every(money)
    && total === Math.max(0, base + extra - discount) && due === Math.max(0, total - paid)
    && (settled ? paid >= total : partial ? paid > 0 && due > 0 : unpaid && paid === 0);
  if (!verified) return { label: settled ? "입금완료 · 금액 확인 필요" : "결제 내역 확인 필요" };
  const open = active.has(status) && due > 0 && (partial || unpaid) && (bank || store);
  return { verified, total, paid, due, extra, discount, settled: due === 0, open,
    transfer: open && bank, visit: open && store,
    label: settled ? "입금완료" : !due ? "결제할 금액 없음" : !open ? "결제 상태 확인 필요"
      : partial ? "부분입금" : store ? "방문결제 대기" : "입금대기" };
}

const compact = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[\s-]+/g,"");

export function matchingOrders(rows, query, dueOnly) {
  const key = compact(query);
  return rows.filter(row => {
    if (dueOnly && !billingView(row).open) return false;
    if (!key) return true;
    const fields = [row.order_no, row.customer_name, row.company_name, row.address, row.address_detail,
      ...(row.order_items || []).flatMap(item => [item.product_code, item.brand, item.product_name])];
    return fields.some(value => compact(value).includes(key));
  });
}

export function buyerNote(value) {
  const memo = String(value || "");
  const marker = "[요청사항]";
  const start = memo.indexOf(marker);
  if (start < 0) return memo.trim();
  const note = memo.slice(start + marker.length).trim();
  return note === "없음" ? "" : note;
}
