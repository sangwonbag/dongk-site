import { supabase } from "../lib/supabaseClient.js";
import { requireCustomerOrderIdentity } from "./orderAccess.js";
import { isKccDecotileProduct, getProductUnit } from "../utils/brandUtils.js";
import { isProductSoldOut } from "../utils/soldOutUtils.js";
import { findReorderProduct, reorderUnitMatches, unchangedReorder } from "../utils/reorder.mjs";

const fields = "id, slug, name, product_code, price, thickness, size_text, unit, image_url, description, is_active, sort_order, categories!inner(name), brands!inner(name)";

export async function resolveReorder(ownerId, history, signal) {
  if (await requireCustomerOrderIdentity() !== ownerId) throw new Error("계정이 변경되었습니다. 주문내역에서 다시 선택해 주세요.");
  // Exact ID and exact code queries only. No cached price, no fuzzy or local fallback.
  const ids = [...new Set(history.map(i => String(i.product_id ?? "")).filter(i => /^\d+$/.test(i)))];
  const codes = [...new Set(history.map(i => String(i.product_code || i.code || "").trim()).filter(Boolean))];
  const results = [];
  for (const [field, values] of [["id", ids], ["product_code", codes]]) {
    for (let start = 0; start < values.length; start += 40) {
      let q = supabase.from("products").select(fields).eq("is_active", true).in(field, values.slice(start, start + 40)).limit(1000);
      if (signal) q = q.abortSignal(signal);
      const { data, error } = await q;
      if (error || !Array.isArray(data) || data.length >= 1000) throw new Error("현재 자재 정보를 확인하지 못했습니다. 다시 시도해 주세요.");
      results.push(...data);
    }
  }
  const products = [...new Map(results.map(p => [p.id, p])).values()];
  if (await requireCustomerOrderIdentity() !== ownerId) throw new Error("계정이 변경되었습니다.");
  return history.map(old => {
    const p = findReorderProduct(old, products);
    if (!p) return { old, reason: "규격·판매 여부 확인 필요" };
    const item = {
      id: String(p.id), product_id: p.id, code: p.product_code, product_code: p.product_code,
      name: p.name, brand: p.brands.name, category: p.categories.name,
      spec: p.size_text || p.thickness || "", thickness: p.thickness,
      specs: { size: p.size_text, thickness: p.thickness, packing: p.unit },
      thumbnail: p.image_url, image: p.image_url, image_url: p.image_url,
      slug: p.slug, price: Number(p.price), description: p.description,
      sort_order: p.sort_order, active: p.is_active, reorderSource: true
    };
    item.unit = getProductUnit(item);
    if (isProductSoldOut(item)) return { old, reason: "일시 품절 · 입고 문의" };
    if (!isKccDecotileProduct(item) || !Number.isFinite(item.price) || item.price <= 0) return { old, reason: "현재 단가 견적 필요" };
    if (!reorderUnitMatches(old.unit, item.unit)) return { old, reason: "판매 단위 확인 필요" };
    return { old, item };
  });
}

export async function verifyReorderPrices(ownerId, checkoutItems) {
  const originals = checkoutItems.filter(i => i.reorderSource);
  if (!originals.length) throw new Error("재주문 자재를 다시 선택해 주세요.");
  const latest = await resolveReorder(ownerId, originals.map(i => ({ ...i, product_name: i.name })));
  if (latest.some((row, i) => !unchangedReorder(originals[i], row.item))) {
    throw new Error("선택하신 자재의 가격 또는 판매 상태가 변경되었습니다. 주문내역에서 다시 주문을 선택해 주세요.");
  }
}
