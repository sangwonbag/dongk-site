import { vatIncluded } from "./vatIncluded.js";

// Only catalog / cart / live reorder lines enter here. Saved order lines and
// confirmed quotes already carry their final amounts and must never be taxed again.
export function getSupplyPrice(item) {
  const value = item?.price;
  const text = String(value ?? "").trim().replace(/^₩\s*/, "").replace(/\s*원$/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(text)) return 0;
  const supply = Number(text.replace(/,/g, ""));
  return Number.isSafeInteger(supply) && supply > 0 ? supply : 0;
}

export function getItemUnitPrice(item, quantity = item?.quantity) {
  const supply = getSupplyPrice({ price: item?.price ?? item?.unit_price });
  if (!supply) return 0;
  const narrow = item.brand === "서울" && (
    String(item.line || "").includes("소폭") || String(item.name || "").includes("소폭") ||
    String(item.spec || item.specs?.size || "").includes("53")
  );
  return vatIncluded(narrow && quantity >= 10 ? 73000 : supply);
}

export function includedAmounts(gross) {
  const vat = Math.round(gross / 11);
  return { supply: gross - vat, vat, gross };
}
