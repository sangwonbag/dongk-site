import { getItemUnitPrice } from './orderPricing.mjs';

// Cart/direct/reorder only. A signed quote is priced by its separate server flow.
// These are user-facing input checks, never an authoritative price or payment decision.
export function checkedCheckoutLines(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 300) return null;
  const result = [];
  let sum = 0;
  for (const row of items) {
    const q = row?.quantity;
    if (typeof q !== 'number' && !(typeof q === 'string' && /^\d+$/.test(q.trim()))) return null;
    const quantity = Number(q);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100000) return null;
    const price = getItemUnitPrice(row, quantity);
    if (!Number.isSafeInteger(price) || price <= 0 || price > 1000000000) return null;
    sum += price * quantity;
    if (!Number.isSafeInteger(sum) || sum > 100000000000) return null;
    result.push({...row, quantity, price});
  }
  return result;
}
