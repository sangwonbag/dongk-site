import { getItemUnitPrice } from './orderPricing.mjs';

// Match the freight parser: only an all-zero fractional part denotes whole units.
// Validate text before Number() so precision loss cannot hide a fraction.
function wholeQuantity(value) {
  if (typeof value !== 'number' &&
      !(typeof value === 'string' && /^\d+(?:\.0+)?$/.test(value.trim()))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 1 && count <= 100000 ? count : null;
}

// Never concatenate saved strings or make an invalid row valid by rounding it.
export function addCartQuantities(current, incoming) {
  const left = wholeQuantity(current);
  const right = wholeQuantity(incoming);
  if (left === null) return current;
  if (right === null) return incoming;
  return left + right;
}

// Cart/direct/reorder only. A signed quote is priced by its separate server flow.
// These are user-facing input checks, never an authoritative price or payment decision.
export function checkedCheckoutLines(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 300) return null;
  const result = [];
  let sum = 0;
  for (const row of items) {
    const quantity = wholeQuantity(row?.quantity);
    if (quantity === null) return null;
    const price = getItemUnitPrice(row, quantity);
    if (!Number.isSafeInteger(price) || price <= 0 || price > 1000000000) return null;
    sum += price * quantity;
    if (!Number.isSafeInteger(sum) || sum > 100000000000) return null;
    result.push({...row, quantity, price});
  }
  return result;
}
