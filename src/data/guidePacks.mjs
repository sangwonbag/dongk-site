import { calculateTileQuantity } from '../utils/guideQuantity.mjs';
import { tileQuote } from '../utils/quoteHandoff.mjs';

// Pack figures are SKU-specific. A tile dimension alone does not determine coverage.
export const packs = {
  '30192M': ['KCC', '센스타일 프로', '데코타일-kcc-kcc_pro-30192m', '600×600mm', '3T', 9, 3.24],
  B0157M: ['KCC', '센스레이', '데코타일-kcc-kcc_pro-b0157m', '600×600mm', '5T', 6, 2.16],
  B3182J: ['KCC', '센스레이', '데코타일-kcc-kcc_pro-b3182j', '457.2×914.4mm', '5T', 6, 2.51],
  B0114J: ['KCC', '센스레이', '데코타일-kcc-kcc_pro-b0114j', '457.2×914.4mm', '5T', 6, 2.51],
  AB6741: ['동신', '아트타일', '데코타일-동신-아트타일-ab6741', '180×920mm', '3T', 20, 3.31]
};

const thumbnails = {
  "30192M": "/images/Thumbnail_Image/materials/데코타일/KCC/KCC_pro/KCC프로 600각/30192M.webp",
  "B0157M": "/images/catalog-20261221/B0157M.webp",
  "B3182J": "/images/Thumbnail_Image/materials/데코타일/KCC/KCC_pro/KCC프로 사각/5.0T/B3182J.webp",
  "B0114J": "/images/Thumbnail_Image/materials/데코타일/KCC/KCC_pro/KCC프로 사각/5.0T/B0114J.webp",
  "AB6741": "/images/Thumbnail_Image/materials/데코타일/동신/아트타일/동신 아트 우드/AB6741.png"
};

export function comparePacks(codes, area = 20) {
  return codes.map(code => {
    const [brand, line, id, size, thickness, pieces, coverage] = packs[code];
    const result = Number(area) <= 1000 && calculateTileQuantity(area, coverage, 5);
    return { id, code, brand, line, size, thickness, pieces, coverage, thumbnail: thumbnails[code],
      label: brand + ' ' + line + ' ' + code,
      path: '/materials/' + encodeURIComponent(id), quantity: result ? result.boxes : null };
  });
}

// A blank site area is a worked example only. Never quote the example quantities.
export function packInquiry(row, area, topic, waste = 5) {
  const estimate = tileQuote(area, row.coverage, waste);
  if (!estimate || Number(area) > 1000) return { requestMemo: topic + ' · ' + row.label + ' 수량과 가격 상담 요청' };
  return {
    ...estimate.state,
    requestMemo: topic + ' · ' + row.label + ' · ' + estimate.state.requestMemo,
    quoteItems: [{
      id: row.id, product_id: row.id, brand: row.brand, name: row.label, code: row.code,
      thumbnail: row.thumbnail, category: '데코타일', spec: row.size + ' · ' + row.thickness, unit: 'BOX', quantity: estimate.boxes
    }]
  };
}

export const calculatorPresets = [
  { label: '457각 16장', coverage: 3.34 },
  { label: '600각 9장', coverage: 3.24 },
  ...comparePacks(['B3182J','B0157M','AB6741'])
];

export function calculatorInquiry(area, coverage, waste, selected, topic) {
  const result = tileQuote(area, coverage, waste);
  if (selected?.code && selected.coverage === Number(coverage)) {
    if (result && Number(area) > 1000) {
      return { ...result.state, requestMemo: selected.label + ' · ' + result.state.requestMemo };
    }
    return packInquiry(selected, area, '데코타일 수량 확인', waste);
  }
  return result?.state || topic;
}
