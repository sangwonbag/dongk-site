import { normalizeCaseBrand, splitCaseMaterials, caseChunkHasSku } from './constructionCaseMatcher.js';

// Verified active DB-only material (not present in the static catalog).
const supplementalMaterials = [{ id: '데코타일-대진-dot8220', code: 'DOT8220', brand: '대진' }];

// Public cards and admin tools share exactly the same matching rules. Each
// caller supplies only the product fields it needs in the returned objects.
export function createCaseMaterialResolver(materials) {
  const materialById = new Map();
  const materialsByBrand = new Map();
  for (const material of [...materials, ...supplementalMaterials]) {
    if (material.id) materialById.set(String(material.id).toLowerCase(), material);
    const brand = normalizeCaseBrand(material.brand);
    if (brand) {
      if (!materialsByBrand.has(brand)) materialsByBrand.set(brand, []);
      materialsByBrand.get(brand).push(material);
    }
  }

  function matchMaterialFromText(text, inheritedBrand = '') {
    const brand = normalizeCaseBrand(text) || inheritedBrand;
    if (!brand || !text) return null;
    const matches = (materialsByBrand.get(brand) || []).filter(material => caseChunkHasSku(text, material.code));
    return matches.length === 1 ? matches[0] : null;
  }

  function resolveCaseMaterialLinks(caseItem) {
    if (!caseItem) return [];
    const product = caseItem.products || {};
    const primary = product.slug ? (materialById.get(String(product.slug).toLowerCase()) ||
      { id: product.slug, code: product.product_code }) : null;
    const summary = String(caseItem.material_summary || '').trim();
    const inheritedBrand = normalizeCaseBrand(summary) || normalizeCaseBrand(caseItem.title);
    const chunks = splitCaseMaterials(summary);
    if (!chunks.length && primary) chunks.push(product.name || product.product_code || '시공 자재 상세');
    const result = chunks.map(chunk => {
      const isPrimary = primary && (chunks.length === 1 || caseChunkHasSku(chunk, product.product_code));
      const match = isPrimary ? primary : matchMaterialFromText(chunk, inheritedBrand);
      return {
        label: chunk,
        path: match?.id ? '/materials/' + encodeURIComponent(match.id) : null,
        isDirectDetail: Boolean(match?.id),
        code: match?.code || '',
      };
    });
    // Do not lose a valid joined product if the legacy summary omitted its SKU.
    if (primary && !result.some(link => link.path === '/materials/' + encodeURIComponent(primary.id))) {
      result.unshift({ label: product.name || product.product_code, path: '/materials/' + encodeURIComponent(primary.id),
        isDirectDetail: true, code: primary.code || '' });
    }
    return result;
  }

  return { matchMaterialFromText, resolveCaseMaterialLinks };
}
