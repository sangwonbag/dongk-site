/**
 * Versioned brand-shipment snapshots stored in the existing order memo.
 * These describe a shipment plan; they do not create separate orders or carrier jobs.
 * A stored v1 decision is validated against its v1 rule, never a future live policy.
 */
export const SHIPPING_SNAPSHOT_TAG = "[동경배송그룹:v1]";
const SNAPSHOT_VERSION = 1;
const SNAPSHOT_THRESHOLD_BOXES = 50;
const METHOD_LABELS = Object.freeze({
  free_shipping: "무료배송",
  cargo: "대신화물 지점 배송",
  kyungdong: "경동화물 지점 배송",
  quick: "퀵 배송",
  pickup: "직접 수령"
});

const isWholeNumber = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const stringValue = (value) => typeof value === "string" ? value : "";
const identifier = (value) => typeof value === "string" || typeof value === "number" ? String(value) : null;

const getItemReferences = (group) => {
  if (Array.isArray(group.itemRefs)) {
    if (group.itemRefs.length === 0) return null;
    const result = [];
    for (const ref of group.itemRefs) {
      if (!ref || !isWholeNumber(ref.index) || !isWholeNumber(ref.quantity) || ref.quantity < 1) return null;
      result.push({
        index: ref.index,
        id: identifier(ref.id),
        code: stringValue(ref.code),
        name: stringValue(ref.name),
        quantity: ref.quantity
      });
    }
    return result;
  }
  if (!Array.isArray(group.items) || group.items.length === 0 ||
      !Array.isArray(group.itemIndexes) || group.itemIndexes.length !== group.items.length) return null;
  const result = [];
  for (let i = 0; i < group.items.length; i += 1) {
    const item = group.items[i];
    const index = group.itemIndexes[i];
    if (!item || typeof item !== "object" || !isWholeNumber(index)) return null;
    // Match the existing order_items quantity normalization, without copying arbitrary item data.
    const quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
    if (!isWholeNumber(quantity)) return null;
    result.push({
      index,
      id: identifier(item.id),
      code: stringValue(item.code || item.product_code),
      name: stringValue(item.name || item.product_name),
      quantity
    });
  }
  return result;
};

const normalizeGroup = (group) => {
  if (!group || typeof group !== "object" || Array.isArray(group)) return null;
  const brand = typeof group.brand === "string" ? group.brand.trim().toUpperCase() : null;
  if (brand === "" || brand === "기타" || brand === "UNKNOWN") return null;
  if (typeof group.id !== "string" || !isWholeNumber(group.decotileBoxes)) return null;
  const itemRefs = getItemReferences(group);
  if (!itemRefs) return null;
  const totalQuantity = itemRefs.reduce((sum, ref) => sum + ref.quantity, 0);
  if (!isWholeNumber(totalQuantity) || group.decotileBoxes > totalQuantity) return null;
  if (brand) {
    if (group.id !== `brand:${brand}`) return null;
  } else {
    // Unidentified brands must never be consolidated into an artificial shared brand.
    if (itemRefs.length !== 1 || group.id !== `unknown:${itemRefs[0].index}`) return null;
  }
  const eligible = Boolean(brand) && group.decotileBoxes >= SNAPSHOT_THRESHOLD_BOXES;
  if (group.eligible !== eligible || !Object.hasOwn(METHOD_LABELS, group.method)) return null;
  if (group.method === "free_shipping" && !eligible) return null;
  const noFee = group.method === "free_shipping" || group.method === "pickup";
  if (group.feeStatus !== (noFee ? "free" : "cod")) return null;
  if (group.feeAmount !== (noFee ? 0 : null)) return null;

  return {
    id: group.id,
    brand,
    brandLabel: brand || `브랜드 확인 필요 (상품 ${itemRefs[0].index + 1})`,
    itemRefs,
    itemIndexes: itemRefs.map(ref => ref.index),
    decotileBoxes: group.decotileBoxes,
    eligible,
    method: group.method,
    methodLabel: METHOD_LABELS[group.method],
    feeStatus: noFee ? "free" : "cod",
    feeAmount: noFee ? 0 : null,
    feeLabel: group.method === "free_shipping" ? "0원 (무료배송)"
      : group.method === "pickup" ? "0원 (직접 수령)"
        : "착불 (수령 시 별도 결제)"
  };
};

const normalizeGroups = (input) => {
  if (!Array.isArray(input) || input.length === 0) return null;
  const groups = [];
  const groupIds = new Set();
  const itemIndexes = new Set();
  for (const group of input) {
    const normalized = normalizeGroup(group);
    if (!normalized || groupIds.has(normalized.id)) return null;
    groupIds.add(normalized.id);
    for (const ref of normalized.itemRefs) {
      if (itemIndexes.has(ref.index)) return null;
      itemIndexes.add(ref.index);
    }
    groups.push(normalized);
  }
  return groups;
};

/** Strip only reserved metadata lines; leave arbitrary user memo text intact. */
export const readShippingMemo = (rawMemo = "") => {
  const memo = typeof rawMemo === "string" ? rawMemo : "";
  const matches = [];
  const cleanMemo = memo.replace(/^[\t ]*\[동경배송그룹:v[^\]\r\n]*\][^\r\n]*(?:\r?\n|$)/gm, line => {
    matches.push(line.replace(/\r?\n$/, "").trimStart());
    return "";
  });
  if (matches.length === 0) return { cleanMemo, groups: [], hasSnapshot: false, valid: false };
  if (matches.length !== 1 || !matches[0].startsWith(SHIPPING_SNAPSHOT_TAG)) {
    return { cleanMemo, groups: [], hasSnapshot: true, valid: false };
  }
  try {
    const payload = JSON.parse(matches[0].slice(SHIPPING_SNAPSHOT_TAG.length).trim());
    if (payload?.version !== SNAPSHOT_VERSION || payload?.thresholdBoxes !== SNAPSHOT_THRESHOLD_BOXES) {
      return { cleanMemo, groups: [], hasSnapshot: true, valid: false };
    }
    if (payload.memoLength != null && (!isWholeNumber(payload.memoLength) || payload.memoLength > cleanMemo.length)) {
      return { cleanMemo, groups: [], hasSnapshot: true, valid: false };
    }
    const groups = normalizeGroups(payload.groups);
    const hasMemoBoundary = isWholeNumber(payload.memoLength);
    return {
      cleanMemo,
      groups: groups || [],
      hasSnapshot: true,
      valid: Boolean(groups),
      originalMemo: hasMemoBoundary ? cleanMemo.slice(0, payload.memoLength) : null,
      trailingMemo: hasMemoBoundary ? cleanMemo.slice(payload.memoLength) : null
    };
  } catch {
    return { cleanMemo, groups: [], hasSnapshot: true, valid: false };
  }
};

/** The metadata is prefixed so its removal preserves the original memo byte-for-byte. */
export const packShippingMemo = (rawMemo, rawGroups) => {
  const groups = normalizeGroups(rawGroups);
  if (!groups) throw new Error("브랜드별 배송 정보를 확인할 수 없습니다. 주문 내용을 다시 확인해 주세요.");
  const { cleanMemo } = readShippingMemo(rawMemo);
  const snapshot = `${SHIPPING_SNAPSHOT_TAG} ${JSON.stringify({
    version: SNAPSHOT_VERSION,
    thresholdBoxes: SNAPSHOT_THRESHOLD_BOXES,
    memoLength: cleanMemo.length,
    groups
  })}`;
  return cleanMemo === "" ? snapshot : `${snapshot}\n${cleanMemo}`;
};

const resolveStoredGroups = (order) => {
  if (!order || typeof order !== "object") return { groups: [], invalid: false };
  const saved = normalizeGroups(order.shipping_groups);
  if (saved) return { groups: saved, invalid: false };
  const parsed = readShippingMemo(order.memo);
  if (parsed.valid) return { groups: parsed.groups, invalid: false };
  const explicitInvalid = order.shipping_groups != null &&
    (!Array.isArray(order.shipping_groups) || order.shipping_groups.length > 0);
  return {
    groups: [],
    invalid: explicitInvalid || (parsed.hasSnapshot && !parsed.valid) || order.shipping_snapshot_status === "invalid"
  };
};

export const getStoredShippingGroups = (order) => resolveStoredGroups(order).groups;

/** Read saved decisions; never infer free delivery from shipping_fee === 0. */
export const getStoredShippingSummary = (order) => {
  const { groups, invalid } = resolveStoredGroups(order);
  if (groups.length > 0) {
    const hasCod = groups.some(group => group.feeStatus === "cod");
    const hasFree = groups.some(group => group.feeStatus === "free");
    const allPickup = groups.every(group => group.method === "pickup");
    const method = groups.every(group => group.method === groups[0].method) ? groups[0].method : "split";
    const feeStatus = hasCod ? (hasFree ? "partial_cod" : "cod") : "free";
    const feeLabel = feeStatus === "partial_cod" ? "일부 무료 · 일부 착불 (브랜드별 배송)"
      : feeStatus === "cod" ? (groups.length > 1 ? "착불 (브랜드별 운임 별도)" : "착불 (수령 시 별도 결제)")
        : allPickup ? "0원 (직접 수령)"
          : groups.length > 1 ? "0원 (브랜드별 무료배송)" : "0원 (무료배송)";
    return {
      groups,
      feeStatus,
      feeLabel,
      feeAmount: hasCod ? null : 0,
      method,
      methodLabel: method === "split" ? "브랜드별 개별 배송" : METHOD_LABELS[method],
      hasCod,
      hasFree,
      allFree: !hasCod
    };
  }
  if (invalid) {
    return { groups: [], feeStatus: "unconfirmed", feeLabel: "배송비 확인 필요", feeAmount: null, method: null, methodLabel: "배송 방식 확인 필요", hasCod: false, hasFree: false, allFree: false };
  }
  if (order?.delivery_fee_status === "free") {
    const pickup = order.delivery_method === "pickup";
    return { groups: [], feeStatus: "free", feeLabel: pickup ? "0원 (직접 수령)" : "0원 (무료배송)", feeAmount: 0, method: order.delivery_method || null, methodLabel: pickup ? "직접 수령" : "무료배송", hasCod: false, hasFree: true, allFree: true };
  }
  if (order?.delivery_fee_status === "cod") {
    return { groups: [], feeStatus: "cod", feeLabel: "착불 (수령 시 별도 결제)", feeAmount: null, method: order.delivery_method || null, methodLabel: order.delivery_method_label || "배송", hasCod: true, hasFree: false, allFree: false };
  }
  return { groups: [], feeStatus: "unconfirmed", feeLabel: "배송비 별도 안내", feeAmount: null, method: order?.delivery_method || null, methodLabel: order?.delivery_method_label || "배송", hasCod: false, hasFree: false, allFree: false };
};
