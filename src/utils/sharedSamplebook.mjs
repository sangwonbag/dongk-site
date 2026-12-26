export const MAX_SHARE_ITEMS = 12;
export const SHARE_PATH = "/shared-samplebook";
export const DRAFT_KEY = "dkfloor:shared-samplebook:v1";
export function parseRef(value) {
  if (typeof value !== "string" || value.length > 252) return null;
  const match = /^(p|b):([\p{L}\p{N}_-]{1,250})$/u.exec(value);
  return match ? { type: match[1], id: match[2] } : null;
}
export function cleanRefs(values) {
  return [...new Set(Array.isArray(values) ? values.filter(value => parseRef(value)) : [])].slice(0, MAX_SHARE_ITEMS);
}
export function productRef(material) {
  const id = material?.product_id ?? material?.id;
  const ref = id == null ? "" : "p:" + String(id);
  return parseRef(ref) ? ref : "";
}
export function bookRef(book) {
  const ref = book?.id == null ? "" : "b:" + String(book.id);
  return parseRef(ref) ? ref : "";
}
export function sharePath(refs, picked = false) {
  const params = new URLSearchParams();
  if (picked) params.set("picked", "1");
  for (const ref of cleanRefs(refs)) params.append("item", ref);
  const query = params.toString();
  return SHARE_PATH + (query ? "?" + query : "");
}
export function readShare(search) {
  const params = new URLSearchParams(search);
  const refs = cleanRefs(params.getAll("item"));
  return { refs, isShared: params.has("item") || params.has("picked"), picked: params.get("picked") === "1" };
}
export function toggleRef(refs, ref) {
  const current = cleanRefs(refs);
  if (!parseRef(ref)) return current;
  if (current.includes(ref)) return current.filter(item => item !== ref);
  if (current.length >= MAX_SHARE_ITEMS || sharePath([...current, ref]).length > 1800) return current;
  return [...current, ref];
}


// Public comparison data only. Never infer missing measurements or expose a price.
function firstPublicText(...values) {
  for (const v of values) {
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return "";
}
export function publicComparisonFacts(material) {
  const specs = material?.specs || {};
  return {
    code: firstPublicText(material?.code, material?.product_code),
    thickness: firstPublicText(material?.thickness, specs.thickness),
    size: firstPublicText(specs.size, material?.size_text, material?.spec),
    packing: firstPublicText(specs.packing, material?.package, material?.unit)
  };
}
export function comparableEntries(entries) {
  return Array.isArray(entries) ? entries.filter(entry => entry?.type === "p" && !entry.error && !entry.missing) : [];
}
