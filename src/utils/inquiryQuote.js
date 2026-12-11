const asText = value => typeof value === 'string' || typeof value === 'number' ? String(value) : '';

function positiveNumber(value) {
  const raw = asText(value).trim().replaceAll(',', '');
  const number = Number(raw);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

const won = value => Math.round(positiveNumber(value));

function dateOnly(value) {
  const date = asText(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : '';
}

// Keep only quote fields. Internal memos and the original customer transcript
// must not become printable notes when a saved quote is loaded.
export function normalizeQuote(raw) {
  const source = raw ?? {};
  return {
    items: (Array.isArray(source.items) ? source.items : [])
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .map(item => ({
        name: asText(item.name ?? item.product_name),
        code: asText(item.code ?? item.product_code),
        brand: asText(item.brand),
        spec: asText(item.spec ?? item.specification),
        unit: asText(item.unit),
        quantity: positiveNumber(item.quantity ?? 1),
        unitPrice: won(item.unitPrice ?? item.unit_price)
      })),
    labor: won(source.labor),
    demolition: won(source.demolition),
    accessories: won(source.accessories),
    shipping: won(source.shipping),
    other: won(source.other),
    discount: won(source.discount),
    vatIncluded: source.vatIncluded === true,
    notes: asText(source.notes),
    validUntil: dateOnly(source.validUntil)
  };
}

export function quoteTotals(raw) {
  const quote = normalizeQuote(raw);
  const lineTotals = quote.items.map(({ quantity, unitPrice }) => {
    // Correct the binary floating-point error at whole-won rounding boundaries.
    const value = quantity * unitPrice;
    return Math.round(value + value * Number.EPSILON);
  });
  const materials = lineTotals.reduce((sum, amount) => sum + amount, 0);
  const extras = quote.labor + quote.demolition + quote.accessories + quote.shipping + quote.other;
  const discount = Math.min(quote.discount, materials + extras);
  const subtotal = materials + extras - discount;
  // vat is the amount to ADD, not the tax component within a VAT-inclusive price.
  const vat = quote.vatIncluded ? 0 : Math.round(subtotal / 10);
  return { lineTotals, materials, extras, discount, subtotal, vat, total: subtotal + vat };
}
