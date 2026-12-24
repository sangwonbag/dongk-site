// Catalog and cart values are supply prices. Order items already include VAT.
export function vatIncluded(value) {
  const net = Number(String(value ?? 0).replace(/,/g, ""));
  return Number.isFinite(net) && net > 0 ? Math.round(net * 11 / 10) : 0;
}
