import { materials } from '../data/materials.db.js';
import { normalizeCaseBrand, normalizeCaseCode, splitCaseMaterials, caseChunkHasSku } from './constructionCaseMatcher.js';

// Verified active DB-only material (not present in the static catalog).
const supplementalMaterials = [{ id: '데코타일-대진-dot8220', code: 'DOT8220', brand: '대진' }];
const materialById = new Map();
const materialsByBrand = new Map();
for (const m of [...materials, ...supplementalMaterials]) {
  if (m.id) materialById.set(String(m.id).toLowerCase(), m);
  const brand = normalizeCaseBrand(m.brand);
  if (brand) {
    if (!materialsByBrand.has(brand)) materialsByBrand.set(brand, []);
    materialsByBrand.get(brand).push(m);
  }
}

export function matchMaterialFromText(text, inheritedBrand = '') {
  const brand = normalizeCaseBrand(text) || inheritedBrand;
  if (!brand || !text) return null;
  const matches = (materialsByBrand.get(brand) || []).filter(m => caseChunkHasSku(text, m.code));
  return matches.length === 1 ? matches[0] : null;
}

export function resolveCaseMaterialLinks(caseItem) {
  if (!caseItem) return [];
  const p = caseItem.products || {};
  const primary = p.slug ? (materialById.get(String(p.slug).toLowerCase()) ||
    { id: p.slug, code: p.product_code }) : null;
  const summary = String(caseItem.material_summary || '').trim();
  const inheritedBrand = normalizeCaseBrand(summary) || normalizeCaseBrand(caseItem.title);
  const chunks = splitCaseMaterials(summary);
  if (!chunks.length && primary) chunks.push(p.name || p.product_code || '시공 자재 상세');
  const result = chunks.map(chunk => {
    const isPrimary = primary && (chunks.length === 1 || caseChunkHasSku(chunk, p.product_code));
    const match = isPrimary ? primary : matchMaterialFromText(chunk, inheritedBrand);
    return {
      label: chunk,
      path: match?.id ? '/materials/' + encodeURIComponent(match.id) : null,
      isDirectDetail: Boolean(match?.id),
      code: match?.code || ''
    };
  });
  // Do not lose a valid joined product if the legacy summary omitted its SKU.
  if (primary && !result.some(link => link.path === '/materials/' + encodeURIComponent(primary.id))) {
    result.unshift({ label: p.name || p.product_code, path: '/materials/' + encodeURIComponent(primary.id),
      isDirectDetail: true, code: primary.code || '' });
  }
  return result;
}

// Admin selection: resolve an exact active slug, never a partial product code
// or an arbitrary first row from a different manufacturer.
export async function findSupabaseProductId(supabaseClient, material) {
  if (!supabaseClient || !material?.id) return null;
  try {
    const { data, error } = await supabaseClient.from('products')
      .select('id').ilike('slug', String(material.id).replace(/[%_\\]/g, '\\$&'))
      .eq('is_active', true).limit(2);
    return !error && data?.length === 1 ? data[0].id : null;
  } catch (err) {
    console.warn('[caseMaterialUtils] findSupabaseProductId failed:', err);
    return null;
  }
}

export function searchMaterialsForAdmin(query, limit = 15) {
  if (!query || !query.trim()) return [];
  const q = query.trim().toUpperCase();
  const qNoSpace = q.replace(/\s+/g, '');

  const results = [];

  for (const m of materials) {
    const code = String(m.code || '').toUpperCase();
    const codeNoSpace = code.replace(/\s+/g, '');
    const name = String(m.name || '').toUpperCase();
    const brand = String(m.brand || '').toUpperCase();
    const id = String(m.id || '').toUpperCase();

    let score = 0;
    if (codeNoSpace === qNoSpace) score += 100;
    else if (codeNoSpace.startsWith(qNoSpace)) score += 80;
    else if (code.includes(q)) score += 60;
    else if (id.includes(qNoSpace)) score += 50;

    if (name.includes(q)) score += 40;
    if (brand.includes(q)) score += 20;

    if (score > 0) {
      results.push({ item: m, score });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit).map(r => r.item);
}
