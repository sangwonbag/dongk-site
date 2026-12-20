// Shared static + hydrated metadata for observed commercial search queries.
const targets = [
  [
    "데코타일-kcc-kcc_pro-b3182j",
    "KCC 센스레이 B3182J 콘그레이 5T – 데코타일 견적",
    "KCC 센스레이 B3182J 콘그레이 5T, 457.2×914.4mm, 6매/2.51㎡. 제품 규격을 확인하고 자재·시공 무료 견적을 문의하세요.",
    "KCC 센스레이 B3182J 콘그레이"
  ],
  [
    "데코타일-kcc-kcc_pro-b0114j",
    "KCC 센스레이 B0114J 텍스처 콘크리트 5T – 데코타일 견적",
    "KCC 센스레이 B0114J 텍스처 콘크리트 5T, 457.2×914.4mm, 6매/2.51㎡. 제품 규격을 확인하고 자재·시공 무료 견적을 문의하세요.",
    "KCC 센스레이 B0114J 텍스처 콘크리트"
  ],
  [
    "데코타일-동신-아트타일-ab6741",
    "동신 아트타일 AB6741 – 3T 우드 데코타일 견적",
    "동신 아트타일 AB 6741 우드 패턴, 180×920×3mm, 20매/3.31㎡. 제품 규격과 자재·시공 무료 견적을 확인하세요.",
    "동신 아트타일 AB6741"
  ]
];
export const COMMERCIAL_PRODUCT_LINKS = targets.map(([id,,,label]) => ({path: '/materials/'+encodeURIComponent(id), label}));
export const quoteProductSeo = id => {
  const target = targets.find(t => t[0] === String(id || '').normalize('NFC').toLowerCase());
  return target ? { title: target[1]+' | 동경바닥재', description:target[2] } : null;
};
