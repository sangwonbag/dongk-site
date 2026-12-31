// These labels identify inquiry lines, not orderable SKUs. Never infer a
// wallpaper code by stripping the F prefix or borrowing the non-fire-rated price.
const wallLines = [
  { id: 'inquiry-lx-f-diamant', name: 'F디아망/방염', terms: ['디아망'] },
  { id: 'inquiry-lx-f-ceiling-10', name: 'F천정지 (10평)', terms: ['천정지', '10평'] },
];

const normalize = value => String(value || '').normalize('NFKC').toLowerCase()
  .replace(/[\s/()·_-]+/g, '').replaceAll('천장지', '천정지')
  .replace(/엘엑스|엘지/g, 'lx').replaceAll('lx하우시스', 'lx');

export function findLxWallInquiries({ query = '', category, brand, type = 'all', line = 'all' }) {
  const all = value => !value || value === 'all' || value === '전체';
  if (!all(category) && category !== '벽지') return [];
  if (!all(brand) && normalize(brand) !== 'lx') return [];
  const text = normalize(query);
  if (!text && all(category) && all(brand)) return [];
  if (query.trim() && !text) return [];
  const term = text.replace(/lx|방염|벽지|가격문의/g, '');
  // Accept compact and spaced names, without turning a single letter or
  // an unverified catalogue number into a product match.
  if (term && !/^(?:f?디아망|f?천정지(?:10평)?|10평(?:f?천정지)?)$/.test(term)) return [];
  return wallLines.filter(item =>
    [type, line].every(value => all(value) || ['방염', '방염벽지', ...item.terms].includes(normalize(value))) &&
    (!term || item.terms.some(word => term.includes(word)))
  ).map(({ id, name }) => ({
    id, name, category: '벽지', brand: 'LX', unit: '롤',
    spec: '방염 · 가격 문의', quantity: 1
  }));
}
