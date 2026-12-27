const clean = input => typeof input === "string" ? input.trim() : "";
const key = input => clean(input).replace(/^\(\d{5}\)\s*/, "").replace(/\s+/g, "");

// Input is dk_my_orders() for the active session, newest first. Keep only
// fields used for delivery. Never remember prior notes, dates or agreements.
export function recentDeliveries(orders, office) {
  const result = [];
  const used = new Set();
  for (const row of orders || []) {
    if (!row || /cancel|refund|취소|환불/i.test([row.status, row.payment_status].join(" ")) ||
        row.office_pickup_requested || row.delivery_method === "pickup") continue;
    const address = clean(row.address);
    const address_detail = clean(row.address_detail);
    const name = clean(row.customer_name);
    const phone = clean(row.phone);
    const id = JSON.stringify([key(address), key(address_detail), name, phone.replace(/\D/g, "")]);
    if (!address || key(address) === key(office) || !name || !/^\d{10,15}$/.test(phone.replace(/\D/g, "")) || used.has(id)) continue;
    used.add(id);
    result.push({ address, address_detail, name, phone });
    if (result.length === 3) break;
  }
  return result;
}

export function koreaClock(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600_000).toISOString();
  return { date:kst.slice(0,10), time:kst.slice(11,16) };
}

export function deliveryDateError(customer, now = new Date()) {
  const { date, time } = koreaClock(now);
  if (!customer.delivery_date) return null;
  if (customer.delivery_date < date) return { id:"customer_delivery_date", message:"오늘 이후의 희망일을 선택해 주세요." };
  if (customer.delivery_date === date && customer.delivery_time && customer.delivery_time <= time) {
    return { id:"customer_delivery_time", message:"지금보다 늦은 시간이나 시간 미정을 선택해 주세요." };
  }
  return null;
}
