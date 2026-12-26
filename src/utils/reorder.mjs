// Reorders use exact current catalog identity, never historical prices.
const compact = value => String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, "").toUpperCase();
const specKey = value => compact(value).replace(/[×＊*]/g, "X");
const brandKey = value => {
  const brand = compact(value);
  return brand === "이건" ? "이건마루" : brand.includes("한솔") ? "한솔홈데코" : brand;
};
const identity = value => /^\d+$/.test(String(value ?? "")) ? String(value) : "";
export const validReorderQuantity = value => String(value).trim() !== "" && Number.isSafeInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 1000000;
export const validQuoteQuantity = value => String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= 1000;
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
