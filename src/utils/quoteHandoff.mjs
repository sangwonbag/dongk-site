import { calculateTileQuantity } from './guideQuantity.mjs';

// Only use a declared coverage figure. Piece counts and dimensions are not coverage.
export function tileBoxArea(item, option) {
  if (item?.category !== '데코타일') return null;
  const values = option
    ? [option.area, option.package]
    : item.catalogPacking ? [item.catalogPacking]
    : [item.specs?.area, item.area_per_box, item.specs?.packing, item.unit];
  const areas = new Set();
  for (const value of values) {
    const text = String(value ?? '').trim();
    const matches = [...text.matchAll(/(?:^|[^\d.,+\-])(\d+(?:\.\d+)?)\s*(?:㎡|m²|m2)(?!\d)/gi)];
    for (const match of matches) areas.add(Number(match[1]));
    if (value === item.area_per_box && /^\d+(?:\.\d+)?$/.test(text)) areas.add(Number(text));
  }
  const [area] = areas;
  return areas.size === 1 && area >= .01 && area <= 100 ? area : null;
}

export function quoteArea(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 1000 ? String(n) : '';
}

export function tileQuote(area, coverage, waste) {
  const result = calculateTileQuantity(area, coverage, waste);
  if (!result) return null;
  return {
    boxes: result.boxes,
    state: {
      areaPyeong: quoteArea(area),
      requestMemo: '데코타일 수량 검토 요청 · ' + Number(area) + '평, 박스당 ' +
        Number(coverage) + '㎡, 여유율 ' + Number(waste) + '% 기준 예상 ' + result.boxes + '박스'
    }
  };
}

const guideTopics = {
  'vinyl-thickness': '장판 두께별 추천과 가격 비교',
  'vinyl-vs-decotile': '장판과 데코타일 비교',
  'commercial-flooring': '사무실·상업 공간 바닥재',
  'decotile-quantity': '데코타일 필요 수량',
  'wallpaper-quantity': '벽지 필요 수량',
};
export function guideQuote(slug) {
  return Object.hasOwn(guideTopics, slug) ? { requestMemo: guideTopics[slug] + ' 상담 요청' } : {};
}
