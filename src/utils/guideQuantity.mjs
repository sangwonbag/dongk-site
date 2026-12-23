const SQM_PER_PYEONG = 3.305785;
function valid(value, min, max) {
  return String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max;
}
export function calculateTileQuantity(pyeong, boxArea, wastePercent) {
  if (!valid(pyeong, 0.01, 100000) || !valid(boxArea, 0.01, 100) || !valid(wastePercent, 0, 100)) return null;
  const netArea = Number(pyeong) * SQM_PER_PYEONG;
  const orderArea = netArea * (1 + Number(wastePercent) / 100);
  const boxes = Math.ceil(orderArea / Number(boxArea) - 1e-10);
  return { netArea, orderArea, boxes };
}
export function calculateTileMaterialCost(boxes, unitPrice) {
  if (!Number.isSafeInteger(boxes) || boxes < 1 || !valid(unitPrice, 1, 100000000) || !Number.isSafeInteger(Number(unitPrice))) return null;
  const total = boxes * Number(unitPrice);
  return Number.isSafeInteger(total) ? total : null;
}
export function calculateWallpaperQuantity(wallLength, rollWidth, rollLength, cutLength) {
  if (!valid(wallLength, .01, 10000) || !valid(rollWidth, .01, 10) || !valid(rollLength, .01, 1000) || !valid(cutLength, .01, 100)) return null;
  const stripsPerRoll = Math.floor(Number(rollLength) / Number(cutLength) + 1e-10);
  if (!stripsPerRoll) return null;
  const strips = Math.ceil(Number(wallLength) / Number(rollWidth) - 1e-10);
  return { strips, stripsPerRoll, rolls: Math.ceil(strips / stripsPerRoll) };
}
