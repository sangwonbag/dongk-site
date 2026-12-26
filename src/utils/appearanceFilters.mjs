// Only item-specific catalogue names and structured pattern fields are evidence.
// Generic search tags, marketing descriptions, SKU prefixes, shapes and collection
// names are not reliable evidence of an individual product's colour or pattern.
export const COLOR_OPTIONS = [
  ["white", "화이트·아이보리"], ["beige", "베이지"], ["gray", "그레이"],
  ["brown", "브라운"], ["black", "블랙"], ["green", "그린"],
  ["blue", "블루"], ["pink", "핑크·레드"], ["yellow", "옐로우·오렌지"], ["purple", "퍼플"]
];
export const PATTERN_OPTIONS = [
  ["wood", "우드"], ["stone", "스톤·대리석"], ["concrete", "콘크리트"],
  ["terrazzo", "테라조"], ["fabric", "패브릭"], ["solid", "무지"],
  ["herringbone", "헤링본"], ["stripe", "스트라이프"], ["geometric", "기하학"]
];
const norm = v => String(v ?? "").normalize("NFKC").toLowerCase().trim();
const compact = v => norm(v).replace(/\s+/g, "");
const brandKey = v => {
  const b = compact(v);
  if (["lx", "lg", "lx하우시스", "lg하우시스", "lxhauzys", "엘지", "엘엑스"].includes(b)) return "lx";
  if (["kcc", "kcc글라스", "케이씨씨", "케이씨씨글라스"].includes(b)) return "kcc";
  if (["동신", "동신포리마", "dongshin"].includes(b)) return "동신";
  if (["이건", "이건마루"].includes(b)) return "이건";
  if (["한솔", "한솔홈데코"].includes(b)) return "한솔";
  return b;
};
const scopedKey = item => {
  const code = compact(item.code || item.product_code);
  const brand = brandKey(item.brand);
  const category = compact(item.category);
  return code && brand && category ? [brand, category, code].join("\u0000") : "";
};
export const normalizeAppearance = (value, options) => options.some(([id]) => id === value) ? value : "all";
export function buildAppearanceIndex(metadata = []) {
  const index = new Map();
  for (const item of metadata) {
    const key = scopedKey(item);
    if (!key) continue;
    const entries = index.get(key) || [];
    entries.push(item);
    index.set(key, entries);
  }
  return index;
}

function namesOnly(item) {
  const exclusions = [item.brand, item.category, item.line, item.series, item.collection, item.catalog, item.code, item.product_code]
    .filter(s => typeof s === "string" && s.trim()).map(norm).sort((a, b) => b.length - a.length);
  return [item.productName, item.name, item.product_name, item.pattern_name]
    .filter(s => typeof s === "string" && s.trim())
    .map(s => {
      let value = norm(s);
      for (const exclusion of exclusions) value = value.split(exclusion).join(" ");
      return value;
    }).join(" ");
}
const COLOR_RULES = [
  ["white", /화이트|아이보리|백색|흰색|\b(?:white|ivory)\b/],
  ["beige", /베이지|크림|\b(?:beige|cream)\b/],
  ["gray", /그레이|회색|쥐색|차콜|\b(?:grey|gray|charcoal)\b/],
  ["brown", /브라운|갈색|밤색|\bbrown\b/],
  ["black", /블랙|검정|흑색|\bblack\b/],
  ["green", /그린|녹색|연두|올리브|민트|라임(?!\s*오크)|\b(?:green|olive|mint)\b/],
  ["blue", /블루|파랑|청색|네이비|\b(?:blue|navy)\b/],
  ["pink", /핑크|레드|분홍|빨강|버건디|\b(?:pink|red|burgundy)\b/],
  ["yellow", /옐로우|옐로|노랑|노란|오렌지|주황|\b(?:yellow|orange)\b/],
  ["purple", /퍼플|보라|바이올렛|\b(?:purple|violet)\b/]
];
const PATTERN_RULES = [
  ["wood", /우드|나뭇결|나무결|원목|오크|월넛|티크|메이플|애쉬|\b(?:wood|oak|walnut|teak|maple|ash)\b/],
  ["stone", /스톤|대리석|석재|마블|트라버틴|트래버틴|\b(?:stone|marble|travertine)\b/],
  ["concrete", /콘크리트|시멘트|\b(?:concrete|cement)\b/],
  ["terrazzo", /테라조|테라죠|테라쪼|\bterrazzo\b/],
  ["fabric", /패브릭|직물|린넨|라탄|\b(?:fabric|linen|textile)\b/],
  ["solid", /무지|솔리드|단색|\b(?:solid|plain)\b/],
  ["herringbone", /헤링본|쉐브론|셰브론|\b(?:herringbone|chevron)\b/],
  ["stripe", /스트라이프|줄무늬|\b(?:stripe|striped)\b/],
  ["geometric", /기하학|지오메트릭|\bgeometric\b/]
];
function matches(rules, value) {
  return rules.filter(([, rx]) => rx.test(value)).map(([id]) => id);
}
function unique(values) { return [...new Set(values)]; }
const one = values => unique(values).length === 1 ? values[0] : null;
const fieldText = values => values.filter(v => typeof v === "string").map(norm).join(" ");
export function getAppearance(item, index = new Map()) {
  if (!item) return { color: null, patterns: [] };
  const entries = index.get(scopedKey(item)) || [];
  const directNames = namesOnly(item);
  const directColors = matches(COLOR_RULES, fieldText([item.color, item.colour, item.color_name, item.specs?.color, directNames]));
  const metadataColors = unique(entries.flatMap(entry => matches(COLOR_RULES, namesOnly(entry))));
  const color = directColors.length ? one(directColors) : one(metadataColors);
  const explicit = fieldText([item.pattern, item.pattern_type, item.pattern_group, item.pattern_name, item.shape, item.shape_kr, item.subCategory, item.specs?.pattern, directNames]);
  const directPatterns = matches(PATTERN_RULES, explicit);
  // Do not borrow a different variant's pattern when duplicate identifiers disagree.
  const metadataPatterns = entries.map(entry => matches(PATTERN_RULES, namesOnly(entry)));
  const consensusPatterns = metadataPatterns.length ? metadataPatterns[0].filter(p => metadataPatterns.every(list => list.includes(p))) : [];
  const patterns = unique(directPatterns.length ? directPatterns : consensusPatterns);
  return { color, patterns };
}
export function filterAppearance(items, color, pattern, index) {
  if (color === "all" && pattern === "all") return items;
  return items.filter(item => {
    const appearance = getAppearance(item, index);
    return (color === "all" || appearance.color === color) && (pattern === "all" || appearance.patterns.includes(pattern));
  });
}
