/**
 * Dongkyung Flooring (동경바닥재) - Decotile Unified Calculation Utility
 * 
 * Core Rules:
 * 1 Box Decotile = 1 Pyeong (1박스 = 1평) unconditionally.
 * Required boxes = Required pyeong.
 * Ordered pyeong = Ordered boxes.
 * Only items of the SAME BRAND may share a shipment.
 * 50+ Decotile boxes in one brand shipment qualify that shipment for free delivery.
 * A qualifying brand never makes another brand shipment free.
 */

import { isAccessoryItem } from "./productClassification.js";

export const DECOTILE_FREE_SHIPPING_BOXES = 50;
export const DECOTILE_NOTICE_TEXT = "동일 브랜드 데코타일 50평(50박스) 이상 주문 시 배송비 무료 혜택이 자동 적용됩니다.";

const getCategoryText = (productOrCategory) => {
  if (typeof productOrCategory === "string") return productOrCategory;
  if (!productOrCategory || typeof productOrCategory !== "object") return "";
  const candidates = [
    productOrCategory.category,
    productOrCategory.category_name,
    productOrCategory.categoryName,
    productOrCategory.categories?.name
  ];
  for (const candidate of candidates) {
    const text = typeof candidate === "string" ? candidate : candidate?.name;
    if (typeof text === "string" && text.trim()) return text;
  }
  return "";
};

const normalizeCategory = (value) => value.trim().toLowerCase().replace(/[\s_-]/g, "");

/**
 * Safely check if a product or category string is Decotile.
 * Handles variations: '데코타일', '데코 타일', 'deco_tile', 'decotile', '데코', category_id === 1
 */
export const isDecoTile = (productOrCategory) => {
  if (!productOrCategory) return false;
  
  if (typeof productOrCategory === 'object' && productOrCategory !== null) {
    if (productOrCategory.category_id === 1 || productOrCategory.category_id === '1') {
      return true;
    }
  }

  const categoryStr = getCategoryText(productOrCategory);

  if (!categoryStr) return false;

  const normalized = normalizeCategory(categoryStr);
  return (
    normalized === '데코타일' ||
    normalized === 'decotile' ||
    normalized === 'decotiles' ||
    normalized === '데코' ||
    normalized === '데코타일본드'
  );
};

/**
 * Unify recommended adhesive for Decotile to "데코타일 본드".
 * Non-Decotile categories preserve their respective adhesives.
 */
export const getRecommendedAdhesive = (item) => {
  if (isDecoTile(item)) {
    return "데코타일 본드";
  }

  if (!item) return "상담 문의";

  const brand = (item.brand || '').trim();
  const cat = (item.category || '').trim();

  if (brand === '이건' || cat === '마루') {
    return item.adhesive || "이건마루 친환경 황토풀 / 전용 마루 본드";
  }
  if (cat === '장판') {
    return item.adhesive || "장판 전용 웰딩 시공 / 본드";
  }

  return item.adhesive || "상담 문의";
};


/**
 * Calculate order pyeong for a product item based on quantity.
 * For Decotile: 1 Box = 1 Pyeong (returns box quantity directly).
 * For non-Decotile categories: preserves original calculation formulas.
 * Accessories unconditionally return 0 pyeong.
 */
export const getOrderPyeong = (item, quantityOverride = null) => {
  if (!item || isAccessoryItem(item)) return 0;
  const qty = parseInt(quantityOverride !== null ? quantityOverride : item.quantity) || 1;

  // 1. Decotile Category: 1 Box = 1 Pyeong unconditionally
  if (isDecoTile(item)) {
    return qty;
  }

  // 2. Swan Carpet Tile
  const brand = item.brand || '';
  const category = item.category || '';
  if (brand === '스완' && (category === '카페트타일' || category === '카펫타일')) {
    return qty * 1.21;
  }

  // 3. Other non-decotile categories (Wood flooring, wallpaper, etc.)
  if (item.pyeong !== undefined && item.pyeong !== null && !isNaN(parseFloat(item.pyeong))) {
    return parseFloat(item.pyeong) * qty;
  }
  if (item.area !== undefined && item.area !== null && !isNaN(parseFloat(item.area))) {
    return parseFloat(item.area) * qty;
  }

  return qty;
};

/**
 * Strict box quantity for shipping eligibility only.
 * Invalid quantities must not become a free extra box through `parseInt(...) || 1`.
 * Decimal strings must represent whole boxes ("50", "50.0"; whitespace is OK).
 * Keep the unrelated display/order-pyeong formulas above unchanged.
 */
export const getDecotileBoxQuantity = (item) => {
  if (!item || typeof item !== "object" || Array.isArray(item)) return 0;
  if (!isDecoTile(item) || isAccessoryItem(item)) return 0;
  if (normalizeCategory(getCategoryText(item)) === "데코타일본드") return 0;

  const rawQuantity = item.quantity;
  if (typeof rawQuantity !== "number" && typeof rawQuantity !== "string") return 0;
  if (typeof rawQuantity === "string" && !/^\d+(?:\.0+)?$/.test(rawQuantity.trim())) return 0;
  const quantity = Number(rawQuantity);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0;
};

export const normalizeShippingBrand = (brand) => {
  if (typeof brand !== "string") return null;
  const key = brand.trim().toUpperCase();
  return key && key !== "기타" && key !== "UNKNOWN" ? key : null;
};

/**
 * Only known equal brands may share one shipment. Unknown brands stay isolated
 * by row: missing identity is never evidence that two products share a brand.
 * All payable goods remain in their shipment; only valid decotile material boxes
 * contribute to that shipment's 50-box threshold.
 */
export const groupItemsByShippingBrand = (cartItems) => {
  if (!Array.isArray(cartItems)) return [];
  const groups = new Map();
  cartItems.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const brand = normalizeShippingBrand(item.brand);
    const id = brand ? `brand:${brand}` : `unknown:${index}`;
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        brand,
        brandLabel: brand || `브랜드 확인 필요 (상품 ${index + 1})`,
        itemIndexes: [],
        items: [],
        decotileBoxes: 0,
        eligible: false
      });
    }
    const group = groups.get(id);
    group.itemIndexes.push(index);
    group.items.push(item);
    group.decotileBoxes += getDecotileBoxQuantity(item);
    group.eligible = Boolean(brand) && group.decotileBoxes >= DECOTILE_FREE_SHIPPING_BOXES;
  });
  return [...groups.values()];
};

/** Known brand decotile totals, for quantity/progress display only. */
export const calculateDecotileBoxesByBrand = (cartItems) => {
  return Object.fromEntries(
    groupItemsByShippingBrand(cartItems)
      .filter(group => group.brand && group.decotileBoxes > 0)
      .map(group => [group.brand, group.decotileBoxes])
  );
};

/**
 * Whole-order eligibility requires every separate brand shipment to qualify.
 * hasEligibleBrand and eligibleBrands describe partial benefits without extending
 * them to other brands. Legacy singular metadata exists only for one shipment.
 */
export const getDecotileFreeShippingStatus = (cartItems) => {
  const groups = groupItemsByShippingBrand(cartItems);
  const brandTotals = Object.fromEntries(
    groups.filter(group => group.brand && group.decotileBoxes > 0)
      .map(group => [group.brand, group.decotileBoxes])
  );
  const rankedBrands = Object.entries(brandTotals).sort((a, b) => {
    return b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  });
  const maxBrandBoxes = rankedBrands[0]?.[1] || 0;
  const eligibleBrands = rankedBrands
    .filter(([, boxes]) => boxes >= DECOTILE_FREE_SHIPPING_BOXES)
    .map(([brand]) => brand);
  const eligible = groups.length > 0 && groups.every(group => group.eligible);
  const singleEligibleGroup = groups.length === 1 && groups[0].eligible ? groups[0] : null;

  return {
    eligible,
    hasEligibleBrand: eligibleBrands.length > 0,
    eligibleBrands,
    brandTotals,
    maxBrandBoxes,
    eligibleBrand: singleEligibleGroup?.brand || null,
    eligibleArea: singleEligibleGroup?.decotileBoxes || 0,
    // Closest known brand's progress only; never a whole-order qualification test.
    remainingBoxes: Math.max(0, DECOTILE_FREE_SHIPPING_BOXES - maxBrandBoxes)
  };
};

/**
 * Sum valid material boxes for quantity display, including brands not yet known.
 * This aggregate is NOT a free-shipping eligibility check.
 */
export const calculateDecotileBoxes = (cartItems) => {
  if (!Array.isArray(cartItems)) return 0;
  return cartItems.reduce((sum, item) => sum + getDecotileBoxQuantity(item), 0);
};

/**
 * Check whether every separate brand shipment meets its own 50-box threshold.
 */
export const isDecotileFreeShippingEligible = (cartItems) => {
  return getDecotileFreeShippingStatus(cartItems).eligible;
};
