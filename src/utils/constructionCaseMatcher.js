/**
 * Construction-case-to-product matching.
 * Never infer a different manufacturer from a recycled number or dimensions.
 */
export const normalizeCaseBrand = (value) => {
  const v = String(value || '').toUpperCase();
  if (/KCC|케이씨씨/.test(v)) return 'KCC';
  if (/LX|LG|하우시스/.test(v)) return 'LX';
  if (/동신/.test(v)) return '동신';
  if (/재영/.test(v)) return '재영';
  if (/현대|HYUNDAI/.test(v)) return '현대';
  if (/녹수|NOX/.test(v)) return '녹수';
  if (/대진/.test(v)) return '대진';
  if (/우성/.test(v)) return '우성';
  if (/이건/.test(v)) return '이건';
  if (/동화/.test(v)) return '동화';
  if (/한솔/.test(v)) return '한솔';
  if (/유성/.test(v)) return '유성';
  if (/스완/.test(v)) return '스완';
  if (/구정/.test(v)) return '구정';
  if (/코오롱/.test(v)) return '코오롱';
  if (/(?:^|[^A-Z0-9])KDF(?:$|[^A-Z0-9])/.test(v) || /(?:^|[^가-힣])유니(?:데코)?(?:$|[^가-힣])/.test(v)) return '유니';
  return '';
};

export const normalizeCaseCode = (value) =>
  String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Split material lists, not thousands separators in dimensions.
export function splitCaseMaterials(value) {
  return String(value || '').split(/,(?!\d{3}(?:\D|$))/).map(s => s.trim()).filter(Boolean);
}

// Only match an exact SKU in the material portion of a summary, never a
// partial numeric match, a size, or a similarly named product.
export function caseChunkHasSku(chunk, sku) {
  const code = normalizeCaseCode(sku);
  if (!code || !/\d{3,}/.test(code) || !/^[A-Z0-9]+$/.test(code)) return false;
  const productText = String(chunk || '').split('·')[0].split('(')[0];
  const pattern = '(^|[^A-Z0-9])' + code.split('').join('[\\s_-]*') + '(?![A-Z0-9])';
  return new RegExp(pattern, 'i').test(productText);
}

export function getConstructionCaseMatch(caseItem, material) {
  if (!caseItem || !material || caseItem.is_active === false || caseItem.is_published === false) return null;
  const linked = caseItem.products || {};
  const materialId = material.product_id ??
    (/^\d+$/.test(String(material.id || '')) ? material.id : null);
  if (materialId != null && caseItem.product_id != null &&
      String(materialId) === String(caseItem.product_id)) return 'linked';

  const slug = String(material.slug || material.id || '').trim().toLowerCase();
  if (linked.slug && slug && String(linked.slug).toLowerCase() === slug) return 'linked';

  const sku = material.code || material.product_code;
  const brand = normalizeCaseBrand(material.brand || material.brands?.name);
  const summary = caseItem.material_summary || '';
  const inheritedBrand = normalizeCaseBrand(summary) || normalizeCaseBrand(caseItem.title);
  const linkedSku = linked.product_code || linked.code || '';
  if (!brand || !inheritedBrand) return null;
  if (linkedSku && brand === inheritedBrand && normalizeCaseCode(linkedSku) === normalizeCaseCode(sku)) return 'code';

  const chunks = splitCaseMaterials(summary);
  // A single explicitly linked product is authoritative, not a possible
  // alternative code or old dimension printed in its description.
  if (linkedSku && chunks.length === 1) return null;
  return chunks.some(chunk => (normalizeCaseBrand(chunk) || inheritedBrand) === brand &&
    caseChunkHasSku(chunk, sku)) ? 'code' : null;
}

export const isCaseForMaterial = (caseItem, material) =>
  Boolean(getConstructionCaseMatch(caseItem, material));
