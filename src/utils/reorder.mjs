import { validQuoteQuantity } from "./quickOrder.mjs";
export { validQuoteQuantity };

// Reorders use exact current catalog identity, never historical prices.
const compact = value => String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, "").toUpperCase();
const specKey = value => compact(value).replace(/[×＊*]/g, "X");
const brandKey = value => {
  const brand = compact(value);
  return brand === "이건" ? "이건마루" : brand.includes("한솔") ? "한솔홈데코" : brand;
};
const identity = value => /^\d+$/.test(String(value ?? "")) ? String(value) : "";
export const MAX_REORDER_QUANTITY = 100_000;
export const validReorderQuantity = value => validQuoteQuantity(value) && Number.isSafeInteger(Number(value)) && Number(value) <= MAX_REORDER_QUANTITY;
export function findReorderProduct(item, products) {
  const id = identity(item.product_id);
  const code = compact(item.product_code || item.code);
  const brand = brandKey(item.brand);
  const category = compact(item.category);
  const spec = specKey(item.spec);
  if (!code || !brand || !category || String(item.product_name || "").includes(" / ")) return null;
  const candidates = products.filter(p => {
    if (id && String(p.id) !== id) return false;
    if (p.is_active !== true || compact(p.product_code) !== code ||
      brandKey(p.brands?.name) !== brand || compact(p.categories?.name) !== category) return false;
    // Old options and materially different dimensions must be confirmed manually.
    if (spec && spec !== "표준규격" && spec !== specKey(p.size_text) && spec !== specKey(p.thickness)) return false;
    return true;
  });
  return candidates.length === 1 ? candidates[0] : null;
}
export function reorderUnitMatches(oldUnit, currentUnit) {
  const key = value => ["BOX", "박스"].includes(compact(value)) ? "BOX" : compact(value);
  return Boolean(key(oldUnit)) && key(oldUnit) === key(currentUnit);
}
export function reorderStateOwned(state, user) {
  return state?.purchaseMode === "reorder" && !!user?.isLoggedIn &&
    !!user.id && state.reorderOwnerId === user.id && Array.isArray(state.reorderItems) && state.reorderItems.length > 0;
}
export function unchangedReorder(original, latest) {
  return Boolean(latest && String(original.product_id) === String(latest.product_id) &&
    original.price === latest.price && original.unit === latest.unit &&
    specKey(original.spec) === specKey(latest.spec) &&
    compact(original.code) === compact(latest.code) && validReorderQuantity(original.quantity));
}

export function combineReorderItems(rows) {
  const byId = new Map();
  for (const row of rows) {
    if (!row.item || !validReorderQuantity(row.quantity)) return null;
    const next = { ...row.item, quantity: Number(row.quantity) + (byId.get(row.item.id)?.quantity || 0) };
    if (!validReorderQuantity(next.quantity)) return null;
    byId.set(row.item.id, next);
  }
  return byId.size ? [...byId.values()] : null;
}

const lineId = (old, index) => String(old.id ?? `row-${index}`);

// Store selection and quantity only. Prices and availability must be looked up again.
export function createReorderDraft(ownerId, orderId, rows) {
  return {
    ownerId, orderId, savedAt: Date.now(),
    lines: rows.map(({ old, selected, quantity }, index) => ({
      id: lineId(old, index), selected, quantity: String(quantity)
    }))
  };
}
export function validReorderDraft(draft, ownerId, order, now = Date.now()) {
  if (!ownerId || ownerId !== draft?.ownerId || !order?.id || draft.orderId !== order.id ||
      !Number.isFinite(draft.savedAt) || draft.savedAt > now || now - draft.savedAt > 2 * 60 * 60 * 1000 ||
      !Array.isArray(draft.lines) || !Array.isArray(order.order_items) ||
      draft.lines.length !== order.order_items.length || !draft.lines.length) return false;
  const keys = new Set(order.order_items.map(lineId));
  return draft.lines.every(line => line && keys.delete(line.id) && typeof line.selected === "boolean"
    && typeof line.quantity === "string" && line.quantity.length < 64) && keys.size === 0;
}
export function restoreReorderRows(result, draft, ownerId, order) {
  const lines = validReorderDraft(draft, ownerId, order) ? new Map(draft.lines.map(row => [row.id, row])) : null;
  return result.map((row, index) => {
    const key = lineId(row.old, index);
    const saved = lines?.get(key);
    return {
      ...row, key, selected: saved?.selected ?? true,
      quantity: saved?.quantity ?? String(row.old.quantity ?? "")
    };
  });
}

// Kept in tab memory only, scoped to an individual history entry for browser Back.
// An explicit "다시 선택" also passes the draft in route state so checkout reloads work.
let lastDeparture;
export function rememberReorderDraft(historyKey, draft) {
  lastDeparture = { historyKey, draft };
}
export function returnReorderDraft(location, ownerId, orders) {
  const fromBack = lastDeparture?.historyKey === location.key ? lastDeparture?.draft : null;
  return [fromBack, location.state?.reorderDraft].find(draft => draft &&
    orders.some(order => validReorderDraft(draft, ownerId, order))) ?? null;
}

export function splitReorderRows(rows) {
  const selected = rows.filter(row => row.selected);
  const invalid = selected.some(row => !validQuoteQuantity(row.quantity));
  const totalById = new Map();
  for (const row of selected) {
    if (row.item && validQuoteQuantity(row.quantity) && Number.isSafeInteger(Number(row.quantity))) {
      const id = row.item.id;
      totalById.set(id, (totalById.get(id) ?? 0) + Number(row.quantity));
    }
  }
  const overLimit = new Set([...totalById].filter(([, qty]) => qty > MAX_REORDER_QUANTITY).map(([id]) => id));
  const ready = [];
  const needsQuote = [];
  for (const row of selected) {
    if (row.item && validReorderQuantity(row.quantity) && !overLimit.has(row.item.id)) ready.push(row);
    else if (validQuoteQuantity(row.quantity)) needsQuote.push(row);
  }
  const checkoutItems = invalid ? null : combineReorderItems(ready);
  return { selected, invalid, ready, needsQuote, checkoutItems, overLimit };
}

export function reorderQuoteItems(orderId, rows) {
  return rows.map(({ old, item, key, quantity }, index) => ({
    id: `reorder-${orderId}-${key ?? lineId(old, index)}`,
    product_id: item?.product_id ?? old.product_id ?? undefined,
    name: old.product_name, code: old.product_code, brand: old.brand, category: old.category,
    spec: old.spec, unit: old.unit, quantity: Number(quantity), thumbnail: item?.thumbnail || old.image_url
  }));
}
