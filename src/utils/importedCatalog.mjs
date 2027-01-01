const text = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

// ERP imports contain source identifiers, not a verified manufacturer catalogue.
export function isImportedCatalogProduct(product) {
  return [product?.slug, product?.id].some(value => /^erp-product-[a-z0-9-]+$/i.test(text(value)));
}

export function importedProductFacts(product) {
  const name = text(product?.name || product?.product_name);
  const sourceThickness = name.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*T\b/i)?.[1];
  return {
    name: name || text(product?.product_code || product?.code) || '상품정보 확인 필요',
    code: text(product?.product_code || product?.code),
    brand: text(product?.brands?.name || product?.brand),
    category: text(product?.categories?.name || product?.category),
    thickness: text(product?.thickness || product?.specs?.thickness) || (sourceThickness ? `${sourceThickness}T` : '규격 확인 필요'),
    size: text(product?.size_text || product?.specs?.size) || '규격 확인 필요',
    unit: text(product?.unit || product?.specs?.packing) || '판매 단위 문의',
    description: text(product?.description),
  };
}

export function mapImportedProductRow(row) {
  const facts = importedProductFacts(row);
  return {
    id: row.slug || String(row.id), slug: row.slug, product_id: row.id,
    name: facts.name, code: facts.code, brand: facts.brand, category: facts.category,
    thickness: facts.thickness, size_text: facts.size, unit: facts.unit,
    specs: { thickness: facts.thickness, size: facts.size, packing: facts.unit },
    price: row.price || 0, image_url: row.image_url || null,
    thumbnail: row.image_url || null, image: row.image_url || null,
    description: facts.description, line: '', series: '', collection: '',
    featured: row.is_featured || false, active: row.is_active ?? true,
    sort_order: row.sort_order || 0,
  };
}
