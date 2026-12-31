// Shared static + hydrated metadata for observed commercial search queries.
const targets = [
  [
    "데코타일-kcc-kcc_pro-b0157m",
    "KCC 센스레이 B0157M 베이직 콘크리트 5T | 600각 6장",
    "600×600mm 6장에 2.16㎡입니다. 20평에 재단 여유 5%를 더하면 33박스가 필요합니다. 평수에 맞춰 수량을 계산하고 자재 또는 시공 견적을 요청하세요.",
    "KCC 센스레이 B0157M 베이직 콘크리트"
  ],
  [
    "데코타일-kcc-kcc_pro-30192m",
    "KCC 센스타일 프로 30192M 로만스톤 3T | 600각 9장",
    "KCC 30192M은 600×600mm 9장에 3.24㎡입니다. 20평에 재단 여유 5%를 더하면 22박스입니다. 자재 가격과 시공 포함 견적을 확인하세요.",
    "KCC 센스타일 프로 30192M 로만스톤"
  ],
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
    "동신 아트타일 AB6741 | 우드 데코타일 3T 규격과 박스 수",
    "동신 AB6741(AB 6741)은 180×920mm 우드 데코타일로 한 박스에 20장, 3.31㎡입니다. 20평에 재단 여유 5%를 더한 예상 수량은 21박스입니다.",
    "동신 아트타일 AB6741"
  ]
];
export const COMMERCIAL_PRODUCT_LINKS = targets.map(([id,,,label]) => ({path: '/materials/'+encodeURIComponent(id), label}));
export const quoteProductSeo = id => {
  const target = targets.find(t => t[0] === String(id || '').normalize('NFC').toLowerCase());
  return target ? { title: target[1]+' | 동경바닥재', description:target[2] } : null;
};
