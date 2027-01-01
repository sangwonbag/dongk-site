import { materials } from '../data/materials.db.js';
import { createCaseMaterialResolver } from './caseMaterialResolver.js';

// Admin consumers retain complete catalog objects and the existing search API.
export const { matchMaterialFromText, resolveCaseMaterialLinks } = createCaseMaterialResolver(materials);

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
