import {
  getOrderPyeong,
  calculateDecotileBoxes,
  getDecotileFreeShippingStatus,
  groupItemsByShippingBrand,
  isDecotileFreeShippingEligible
} from "./decotileUtils.js";

export const SHIPPING_COD_NOTICE_TEXT = "대신화물 · 경동화물 · 택배 · 퀵 서비스의 배송비는 기본 착불입니다.";
export const DELIVERY_PREFERENCE_STORAGE_KEY = "checkout_delivery_preference_v2";

const DELIVERY_METHOD_LABELS = Object.freeze({
  free_shipping: "무료배송",
  cargo: "대신화물 지점 배송",
  kyungdong: "경동화물 지점 배송",
  quick: "퀵 배송",
  pickup: "직접 수령"
});

export const getProductPyeong = (item) => getOrderPyeong(item);

/** Display quantity only. Never use the cross-brand total for free delivery. */
export const calculateDecorTilePyeong = (cartItems) => calculateDecotileBoxes(cartItems);

/** True only when every distinct brand shipment meets its own threshold. */
export const isDecorTileFreeShipping = (cartItems) => isDecotileFreeShippingEligible(cartItems);

/** Legacy free_shipping becomes automatic, independent decisions per brand. */
export const normalizeDeliveryMethod = (method) => {
  if (method === "free_shipping") return "auto";
  return typeof method === "string" &&
    (method === "auto" || Object.hasOwn(DELIVERY_METHOD_LABELS, method))
    ? method
    : "auto";
};

/** Old cargo was an implicit default; a saved v2 cargo is an intentional choice. */
export const resolveDeliveryPreference = (savedPreference, legacyMethod) => {
  if (savedPreference !== null && savedPreference !== undefined) {
    return normalizeDeliveryMethod(savedPreference);
  }
  const legacy = normalizeDeliveryMethod(legacyMethod);
  return legacy === "cargo" ? "auto" : legacy;
};

/**
 * Resolve each brand shipment independently. A shared explicit carrier choice
 * applies to every group but never merges the groups into one shipment.
 * Internal partial_cod/split values are mapped conservatively for legacy fields.
 */
export const getShippingQuote = (cartItems, preferredMethod = "auto") => {
  const freeShipping = getDecotileFreeShippingStatus(cartItems);
  const preference = normalizeDeliveryMethod(preferredMethod);
  const groups = groupItemsByShippingBrand(cartItems).map(group => {
    const method = preference === "auto"
      ? (group.eligible ? "free_shipping" : "cargo")
      : preference;
    const noDeliveryFee = method === "free_shipping" || method === "pickup";
    return {
      ...group,
      method,
      methodLabel: DELIVERY_METHOD_LABELS[method],
      feeStatus: noDeliveryFee ? "free" : "cod",
      feeLabel: method === "free_shipping"
        ? "0원 (무료배송)"
        : method === "pickup" ? "0원 (직접 수령)" : "착불 (수령 시 별도 결제)",
      feeAmount: noDeliveryFee ? 0 : null
    };
  });

  const hasCod = groups.some(group => group.feeStatus === "cod");
  const hasFreeShipping = groups.some(group => group.method === "free_shipping");
  const isSplit = groups.length > 1;
  const method = groups.length === 0
    ? "cargo"
    : groups.every(group => group.method === groups[0].method) ? groups[0].method : "split";
  const feeStatus = hasCod && hasFreeShipping
    ? "partial_cod"
    : hasCod || groups.length === 0 ? "cod" : "free";
  const feeLabel = groups.length === 0
    ? "배송 대상 없음"
    : feeStatus === "partial_cod"
      ? "일부 무료 · 일부 착불 (브랜드별 배송)"
      : method === "pickup"
        ? "0원 (직접 수령)"
        : feeStatus === "free"
          ? (isSplit ? "0원 (브랜드별 무료배송)" : "0원 (무료배송)")
          : (isSplit ? "착불 (브랜드별 운임 별도)" : "착불 (수령 시 별도 결제)");

  return {
    groups,
    method,
    methodLabel: method === "split" ? "브랜드별 개별 배송" : DELIVERY_METHOD_LABELS[method],
    hasCod,
    hasFreeShipping,
    isSplit,
    feeStatus,
    feeLabel,
    feeAmount: !hasCod && groups.length > 0 ? 0 : null,
    payNowAmount: 0,
    freeShipping
  };
};

/**
 * Keep legacy columns within their existing values. A partially COD order is
 * never stored as globally free. shipping_groups carries the complete plan and
 * is persisted/restored separately by the order service, not a new DB column.
 * Plain fee text also preserves compatibility with the old memo status parser.
 */
export const getShippingOrderFields = (cartItems, preferredMethod = "auto") => {
  const quote = getShippingQuote(cartItems, preferredMethod);
  return {
    delivery_method: quote.method === "split" ? "cargo" : quote.method,
    delivery_method_label: quote.methodLabel,
    delivery_fee: quote.feeStatus === "partial_cod"
      ? "일부 착불" : quote.feeStatus === "cod" ? "착불" : "0원",
    delivery_fee_status: quote.feeStatus === "free" ? "free" : "cod",
    free_shipping_eligible: quote.freeShipping.eligible,
    free_shipping_brand: quote.freeShipping.eligibleBrand,
    free_shipping_area: quote.freeShipping.eligibleArea,
    quick_delivery_requested: quote.groups.some(group => group.method === "quick"),
    office_pickup_requested: quote.groups.length > 0 && quote.groups.every(group => group.method === "pickup"),
    shipping_groups: quote.groups
  };
};

/** Unknown COD amounts remain null; a zero prepaid amount does not mean free. */
export const calculateShippingFee = (
  cartItems,
  existingShippingFee = null,
  preferredMethod = "auto"
) => {
  const quote = getShippingQuote(cartItems, preferredMethod);
  if (quote.feeStatus === "free") return 0;
  return typeof existingShippingFee === "number" &&
    Number.isFinite(existingShippingFee) && existingShippingFee >= 0
    ? existingShippingFee
    : null;
};
