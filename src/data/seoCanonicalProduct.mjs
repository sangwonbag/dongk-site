// Explicit mappings for the three confirmed photograph-copy products.
// Do not normalize arbitrary -2 or (2) suffixes; many are legitimate SKUs.
export const REVIEWED_PHOTO_COPIES = Object.freeze([
  Object.freeze({ original: '벽지-개나리-합지-장폭-39382-3', copy: '벽지-개나리-합지-장폭-39382-3-2', originalId: '102902', copyId: '102901' }),
  Object.freeze({ original: '벽지-개나리-합지-장폭-39394-2', copy: '벽지-개나리-합지-장폭-39394-2-2', originalId: '102976', copyId: '102975' }),
  Object.freeze({ original: '마루-동화-강마루_진테라_진-테라-맥스-브라운', copy: '마루-동화-강마루_진테라_진-테라-맥스-브라운-2', originalId: '101939', copyId: '101938' }),
]);
const canonicalById = new Map(REVIEWED_PHOTO_COPIES.flatMap(({original,copy,originalId,copyId}) =>
  [[original,original],[copy,original],[originalId,original],[copyId,original]]));
export function seoCanonicalProductId(id) {
  const key = String(id ?? '');
  return canonicalById.get(key) ?? key;
}
