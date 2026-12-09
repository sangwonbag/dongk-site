import test from "node:test";
import assert from "node:assert/strict";
import {
  DECOTILE_FREE_SHIPPING_BOXES,
  DECOTILE_NOTICE_TEXT,
  calculateDecotileBoxes,
  calculateDecotileBoxesByBrand,
  getDecotileBoxQuantity,
  getDecotileFreeShippingStatus,
  getOrderPyeong,
  groupItemsByShippingBrand,
  isDecoTile,
  normalizeShippingBrand
} from "../src/utils/decotileUtils.js";
import {
  DELIVERY_PREFERENCE_STORAGE_KEY,
  SHIPPING_COD_NOTICE_TEXT,
  calculateDecorTilePyeong,
  calculateShippingFee,
  getShippingOrderFields,
  getShippingQuote,
  isDecorTileFreeShipping,
  normalizeDeliveryMethod,
  resolveDeliveryPreference
} from "../src/utils/shippingUtils.js";

const tile = (brand, quantity, extra = {}) => ({
  category: "데코타일", brand, quantity, ...extra
});
const partialItems = () => [tile("KCC", 50), tile("동신", 20)];
const groupView = quote => quote.groups.map(group => ({
  brand: group.brand,
  boxes: group.decotileBoxes,
  eligible: group.eligible,
  method: group.method,
  status: group.feeStatus
}));

const eligibilityCases = [
  ["empty cart is never all-free", [], false, false, {}, null, 0, 50],
  ["49 boxes", [tile("KCC", 49)], false, false, { KCC: 49 }, null, 0, 1],
  ["exactly 50 boxes", [tile("KCC", 50)], true, true, { KCC: 50 }, "KCC", 50, 0],
  ["51 boxes", [tile("KCC", 51)], true, true, { KCC: 51 }, "KCC", 51, 0],
  ["same brand different products", [tile("KCC", 30, { id: 1 }), tile("KCC", 20, { id: 2 })], true, true, { KCC: 50 }, "KCC", 50, 0],
  ["trim and case normalization", [tile("KCC", 30), tile(" kcc ", 20)], true, true, { KCC: 50 }, "KCC", 50, 0],
  ["different brands 30+20", [tile("KCC", 30), tile("동신", 20)], false, false, { KCC: 30, 동신: 20 }, null, 0, 20],
  ["different brands 49+49", [tile("KCC", 49), tile("동신", 49)], false, false, { KCC: 49, 동신: 49 }, null, 0, 1],
  ["one eligible brand does not make the order free", partialItems(), false, true, { KCC: 50, 동신: 20 }, null, 0, 0],
  ["two eligible brands have no singular representative", [tile("KCC", 50), tile("동신", 60)], true, true, { KCC: 50, 동신: 60 }, null, 0, 0],
  ["same brand non-decotile quantity excluded", [tile("KCC", 30), tile("KCC", 20, { category: "장판" })], false, false, { KCC: 30 }, null, 0, 20],
  ["different brand non-decotile shipment blocks all-free", [tile("KCC", 50), tile("LX", 20, { category: "장판" })], false, true, { KCC: 50 }, null, 0, 0],
  ["decimal integer string accepted", [tile("KCC", " 050 ")], true, true, { KCC: 50 }, "KCC", 50, 0],
  ["brand aliases not invented", [tile("LX", 30), tile("LG", 20)], false, false, { LX: 30, LG: 20 }, null, 0, 20],
  ["new named brand supported", [tile("새브랜드", 50)], true, true, { 새브랜드: 50 }, "새브랜드", 50, 0]
];

for (const [name, items, eligible, hasEligibleBrand, brandTotals, eligibleBrand, eligibleArea, remainingBoxes] of eligibilityCases) {
  test(`brand shipment policy: ${name}`, () => {
    const status = getDecotileFreeShippingStatus(items);
    assert.equal(status.eligible, eligible);
    assert.equal(status.hasEligibleBrand, hasEligibleBrand);
    assert.deepEqual(status.brandTotals, brandTotals);
    assert.equal(status.eligibleBrand, eligibleBrand);
    assert.equal(status.eligibleArea, eligibleArea);
    assert.equal(status.remainingBoxes, remainingBoxes);
    assert.equal(isDecorTileFreeShipping(items), eligible);
    assert.equal(status.maxBrandBoxes, Math.max(0, ...Object.values(brandTotals)));
  });
}

test("same-brand products form one shipment with original item indexes", () => {
  const items = [tile("KCC", 30, { id: "a" }), tile("동신", 20), tile(" kcc ", 20, { id: "b" })];
  const groups = groupItemsByShippingBrand(items);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].id, "brand:KCC");
  assert.equal(groups[0].brandLabel, "KCC");
  assert.deepEqual(groups[0].itemIndexes, [0, 2]);
  assert.deepEqual(groups[0].items, [items[0], items[2]]);
  assert.equal(groups[0].decotileBoxes, 50);
  assert.equal(groups[0].eligible, true);
  assert.deepEqual(groups[1].itemIndexes, [1]);
});

test("KCC50+Dongshin20 is one free shipment and one COD shipment", () => {
  const quote = getShippingQuote(partialItems());
  assert.deepEqual(groupView(quote), [
    { brand: "KCC", boxes: 50, eligible: true, method: "free_shipping", status: "free" },
    { brand: "동신", boxes: 20, eligible: false, method: "cargo", status: "cod" }
  ]);
  assert.equal(quote.method, "split");
  assert.equal(quote.methodLabel, "브랜드별 개별 배송");
  assert.equal(quote.hasCod, true);
  assert.equal(quote.hasFreeShipping, true);
  assert.equal(quote.isSplit, true);
  assert.equal(quote.feeStatus, "partial_cod");
  assert.equal(quote.feeLabel, "일부 무료 · 일부 착불 (브랜드별 배송)");
  assert.equal(quote.feeAmount, null);
  assert.equal(quote.payNowAmount, 0);
});

test("KCC50+Dongshin50 stays two separate free shipments", () => {
  const quote = getShippingQuote([tile("KCC", 50), tile("동신", 50)]);
  assert.equal(quote.groups.length, 2);
  assert.equal(quote.isSplit, true);
  assert.equal(quote.method, "free_shipping");
  assert.deepEqual(quote.groups.map(group => group.feeStatus), ["free", "free"]);
  assert.equal(quote.feeStatus, "free");
  assert.equal(quote.feeLabel, "0원 (브랜드별 무료배송)");
  assert.equal(quote.freeShipping.eligible, true);
  assert.equal(quote.freeShipping.eligibleBrand, null);
  assert.equal(quote.freeShipping.eligibleArea, 0);
});

test("KCC30+Dongshin20 stays two COD shipments despite display total50", () => {
  const items = [tile("KCC", 30), tile("동신", 20)];
  assert.equal(calculateDecotileBoxes(items), 50);
  assert.equal(calculateDecorTilePyeong(items), 50);
  const quote = getShippingQuote(items);
  assert.equal(quote.groups.length, 2);
  assert.deepEqual(quote.groups.map(group => group.feeStatus), ["cod", "cod"]);
  assert.equal(quote.feeLabel, "착불 (브랜드별 운임 별도)");
  assert.equal(quote.feeAmount, null);
});

test("two eligible brands never make a third small brand free", () => {
  const quote = getShippingQuote([tile("KCC", 50), tile("동신", 50), tile("LX", 1)]);
  assert.deepEqual(quote.groups.map(group => group.feeStatus), ["free", "free", "cod"]);
  assert.equal(quote.freeShipping.eligible, false);
  assert.deepEqual(quote.freeShipping.eligibleBrands, ["KCC", "동신"]);
});

test("unknown brands are isolated per original row and never qualify", () => {
  for (const brand of [undefined, null, "", "  ", "기타", "unknown", 123, {}]) {
    const items = [tile(brand, 30), tile(brand, 20)];
    const groups = groupItemsByShippingBrand(items);
    assert.equal(groups.length, 2);
    assert.deepEqual(groups.map(group => group.id), ["unknown:0", "unknown:1"]);
    assert.deepEqual(groups.map(group => group.brand), [null, null]);
    assert.deepEqual(groups.map(group => group.brandLabel), ["브랜드 확인 필요 (상품 1)", "브랜드 확인 필요 (상품 2)"]);
    assert.deepEqual(groups.map(group => group.eligible), [false, false]);
    assert.deepEqual(calculateDecotileBoxesByBrand(items), {});
    assert.equal(calculateDecotileBoxes(items), 50);
    assert.equal(getShippingQuote(items).feeStatus, "cod");
  }
});

test("unknown brand does not inherit a known qualifying brand benefit", () => {
  const quote = getShippingQuote([tile("KCC", 50), tile(null, 50)]);
  assert.deepEqual(quote.groups.map(group => group.feeStatus), ["free", "cod"]);
  assert.equal(quote.freeShipping.eligible, false);
});

test("same-brand other goods accompany the group without adding eligible boxes", () => {
  const items = [tile("KCC", 50), tile("KCC", 20, { category: "장판" }), tile("KCC", 1, { category: "부자재" })];
  const groups = groupItemsByShippingBrand(items);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].items.length, 3);
  assert.equal(groups[0].decotileBoxes, 50);
  assert.equal(groups[0].eligible, true);
});

test("non-decotile-only and accessory-only shipments have zero qualifying boxes", () => {
  const quote = getShippingQuote([
    tile("KCC", 50, { category: "장판" }),
    tile("동신", 50, { category: "부자재" })
  ]);
  assert.deepEqual(quote.groups.map(group => group.decotileBoxes), [0, 0]);
  assert.deepEqual(quote.groups.map(group => group.feeStatus), ["cod", "cod"]);
});

test("adding and removing another brand changes only aggregate outcome", () => {
  assert.equal(getShippingQuote([tile("KCC", 50)]).feeStatus, "free");
  const partial = getShippingQuote(partialItems());
  assert.equal(partial.groups[0].feeStatus, "free");
  assert.equal(partial.feeStatus, "partial_cod");
  assert.equal(getShippingQuote([tile("KCC", 50)]).feeStatus, "free");
});

test("quantity changes update only the affected brand shipment", () => {
  const quotes = [49, 50, 49].map(qty => getShippingQuote([tile("KCC", qty), tile("동신", 20)]));
  assert.deepEqual(quotes.map(quote => quote.groups[0].feeStatus), ["cod", "free", "cod"]);
  assert.deepEqual(quotes.map(quote => quote.groups[1].feeStatus), ["cod", "cod", "cod"]);
  assert.deepEqual(quotes.map(quote => quote.feeStatus), ["cod", "partial_cod", "cod"]);
});

test("changing a brand regroups its items instead of keeping stale shipments", () => {
  const before = getShippingQuote(partialItems());
  const after = getShippingQuote([tile("동신", 50), tile("동신", 20)]);
  assert.equal(before.groups.length, 2);
  assert.equal(after.groups.length, 1);
  assert.equal(after.groups[0].decotileBoxes, 70);
  assert.equal(after.groups[0].id, "brand:동신");
  assert.equal(after.feeStatus, "free");
});

test("reordering items keeps brand eligibility and shipment identity", () => {
  const left = getShippingQuote([tile("동신", 50), tile("KCC", 50)]);
  const right = getShippingQuote([tile("KCC", 50), tile("동신", 50)]);
  const byBrand = quote => Object.fromEntries(quote.groups.map(group => [group.id, group.feeStatus]));
  assert.deepEqual(byBrand(left), byBrand(right));
  assert.deepEqual(left.freeShipping.eligibleBrands, right.freeShipping.eligibleBrands);
  assert.equal(left.freeShipping.eligibleBrand, null);
});

test("all supported decotile category representations count correctly", () => {
  const variants = [
    { category: "데코 타일" }, { category: "deco_tile" }, { category: "deco-tile" },
    { category: "decotiles" }, { category: "데코" }, { category: { name: "데코타일" } },
    { category: undefined, category_name: "데코타일" },
    { category: undefined, categoryName: "데코타일" },
    { category: undefined, categories: { name: "데코타일" } },
    { category: undefined, category_id: 1 }, { category: undefined, category_id: "1" }
  ];
  for (const variant of variants) {
    const item = tile("KCC", 50, variant);
    assert.equal(isDecoTile(item), true);
    assert.equal(getDecotileBoxQuantity(item), 50);
    assert.equal(getShippingQuote([item]).feeStatus, "free");
  }
});

test("accessories and adhesive categories do not add qualifying boxes", () => {
  const excluded = [
    tile("KCC", 1, { type: "accessory" }), tile("KCC", 1, { product_type: "accessory" }),
    tile("KCC", 1, { category: "데코타일 본드" }),
    tile("KCC", 1, { category: "데코타일본드", type: "material" }),
    tile("KCC", 1, { category: { name: "데코타일 본드" }, category_id: 1 }),
    tile("KCC", 1, { category: "부자재", category_id: 1 })
  ];
  for (const item of excluded) {
    assert.equal(getDecotileBoxQuantity(item), 0);
    assert.equal(getShippingQuote([tile("KCC", 49), item]).feeStatus, "cod");
  }
});

test("invalid quantities never create a phantom box", () => {
  const invalid = [undefined, null, "", " ", 0, "0", -1, "-1", NaN, Infinity, -Infinity,
    50.9, "50.9", "50bad", "bad", "1e2", "0x32", true, false, {}, [], 50n,
    Number.MAX_SAFE_INTEGER + 1];
  for (const quantity of invalid) {
    assert.equal(getDecotileBoxQuantity(tile("KCC", quantity)), 0);
    const items = [tile("KCC", 49), tile("KCC", quantity)];
    assert.equal(getShippingQuote(items).feeStatus, "cod");
    assert.equal(calculateDecotileBoxes(items), 49);
  }
});

test("decimal strings representing whole boxes remain order-compatible", () => {
  for (const quantity of ["50", " 050 ", "50.0", "050.00"]) {
    const item = tile("KCC", quantity);
    assert.equal(getDecotileBoxQuantity(item), 50);
    assert.equal(getOrderPyeong(item), 50);
    assert.equal(getShippingQuote([item]).feeStatus, "free");
  }
});

test("malformed input and empty groups cannot yield all-free", () => {
  for (const items of [undefined, null, {}, "not a cart", 50, [], [null, undefined, 50, [], "데코타일"]]) {
    const quote = getShippingQuote(items);
    assert.deepEqual(quote.groups, []);
    assert.equal(quote.freeShipping.eligible, false);
    assert.equal(quote.feeStatus, "cod");
    assert.equal(quote.feeAmount, null);
    assert.equal(quote.feeLabel, "배송 대상 없음");
    assert.equal(getShippingOrderFields(items).delivery_fee_status, "cod");
  }
});

test("1 box = 1 pyeong ignores physical pack area metadata", () => {
  const item = tile("KCC", 50, { pyeong: 0.5, area: 3.34, sqm: 3.34 });
  assert.equal(getShippingQuote([item]).groups[0].decotileBoxes, 50);
  assert.equal(getOrderPyeong(item), 50);
});

test("unrelated existing pyeong formulas stay intact", () => {
  assert.equal(getOrderPyeong({ brand: "스완", category: "카페트타일", quantity: 2 }), 2.42);
  assert.equal(getOrderPyeong({ category: "마루", quantity: 3, pyeong: 2 }), 6);
  assert.equal(getOrderPyeong({ category: "벽지", quantity: 3, area: 1.5 }), 4.5);
  assert.equal(getOrderPyeong({ category: "부자재", quantity: 100 }), 0);
});

const choiceCases = [
  ["single49", "auto", ["cargo"], "cargo", "cod"],
  ["single49", "free_shipping", ["cargo"], "cargo", "cod"],
  ["single49", "cargo", ["cargo"], "cargo", "cod"],
  ["single49", "kyungdong", ["kyungdong"], "kyungdong", "cod"],
  ["single49", "quick", ["quick"], "quick", "cod"],
  ["single49", "pickup", ["pickup"], "pickup", "free"],
  ["single50", "auto", ["free_shipping"], "free_shipping", "free"],
  ["single50", "free_shipping", ["free_shipping"], "free_shipping", "free"],
  ["single50", "cargo", ["cargo"], "cargo", "cod"],
  ["single50", "kyungdong", ["kyungdong"], "kyungdong", "cod"],
  ["single50", "quick", ["quick"], "quick", "cod"],
  ["single50", "pickup", ["pickup"], "pickup", "free"],
  ["partial", "auto", ["free_shipping", "cargo"], "split", "partial_cod"],
  ["partial", "free_shipping", ["free_shipping", "cargo"], "split", "partial_cod"],
  ["partial", "cargo", ["cargo", "cargo"], "cargo", "cod"],
  ["partial", "kyungdong", ["kyungdong", "kyungdong"], "kyungdong", "cod"],
  ["partial", "quick", ["quick", "quick"], "quick", "cod"],
  ["partial", "pickup", ["pickup", "pickup"], "pickup", "free"]
];

for (const [scenario, preference, methods, expectedMethod, expectedStatus] of choiceCases) {
  test(`each brand obeys shared selection: ${scenario}, ${preference}`, () => {
    const items = scenario === "partial" ? partialItems() : [tile("KCC", scenario === "single50" ? 50 : 49)];
    const quote = getShippingQuote(items, preference);
    const fields = getShippingOrderFields(items, preference);
    assert.deepEqual(quote.groups.map(group => group.method), methods);
    assert.equal(quote.method, expectedMethod);
    assert.equal(quote.feeStatus, expectedStatus);
    assert.equal(quote.payNowAmount, 0);
    assert.equal(fields.delivery_method, expectedMethod === "split" ? "cargo" : expectedMethod);
    assert.equal(fields.delivery_fee_status, expectedStatus === "free" ? "free" : "cod");
    assert.equal(fields.delivery_fee, expectedStatus === "partial_cod" ? "일부 착불" : expectedStatus === "free" ? "0원" : "착불");
    assert.equal(fields.free_shipping_eligible, scenario === "single50");
    assert.equal(fields.free_shipping_brand, scenario === "single50" ? "KCC" : null);
    assert.equal(fields.free_shipping_area, scenario === "single50" ? 50 : 0);
    assert.deepEqual(fields.shipping_groups, quote.groups);
    assert.equal(fields.quick_delivery_requested, preference === "quick");
    assert.equal(fields.office_pickup_requested, preference === "pickup");
    assert.equal(quote.feeAmount, expectedStatus === "free" ? 0 : null);
  });
}

test("partially free order legacy metadata is conservative and preserves every group", () => {
  const fields = getShippingOrderFields(partialItems());
  assert.equal(fields.delivery_method, "cargo");
  assert.equal(fields.delivery_method_label, "브랜드별 개별 배송");
  assert.equal(fields.delivery_method_label.includes("무료"), false);
  assert.equal(fields.delivery_fee, "일부 착불");
  assert.equal(fields.delivery_fee_status, "cod");
  assert.equal(fields.free_shipping_eligible, false);
  assert.equal(fields.free_shipping_brand, null);
  assert.equal(fields.free_shipping_area, 0);
  assert.deepEqual(fields.shipping_groups.map(group => group.feeStatus), ["free", "cod"]);
});

test("all-free multi-brand metadata is plural, never a representative brand", () => {
  const fields = getShippingOrderFields([tile("KCC", 50), tile("동신", 60)]);
  assert.equal(fields.delivery_fee_status, "free");
  assert.equal(fields.free_shipping_eligible, true);
  assert.equal(fields.free_shipping_brand, null);
  assert.equal(fields.free_shipping_area, 0);
  assert.deepEqual(fields.shipping_groups.map(group => [group.brand, group.decotileBoxes]), [["KCC", 50], ["동신", 60]]);
});

test("legacy memo parser preserves aggregate method and fee status including partial COD", () => {
  const scenarios = [
    [[tile("KCC", 50)], "auto"], [[tile("KCC", 49)], "cargo"],
    [[tile("KCC", 50)], "kyungdong"], [[tile("KCC", 50)], "quick"],
    [[tile("KCC", 49)], "pickup"], [partialItems(), "auto"],
    [[tile("KCC", 50), tile("동신", 50)], "auto"]
  ];
  const parser = /\[배송방식\]\s*([^\n|]+)\s*\|\s*배송비:\s*([^\n(]+)\s*\(([^)]+)\)/;
  for (const [items, preference] of scenarios) {
    const fields = getShippingOrderFields(items, preference);
    const memo = `[배송방식] ${fields.delivery_method_label} | 배송비: ${fields.delivery_fee} (${fields.delivery_fee_status})`;
    const match = memo.match(parser);
    assert.ok(match);
    const label = match[1].trim();
    const method = label.includes("무료") ? "free_shipping"
      : label.includes("경동") ? "kyungdong" : label.includes("퀵") ? "quick"
        : label.includes("방문") || label.includes("수령") ? "pickup" : "cargo";
    assert.equal(method, fields.delivery_method);
    assert.equal(match[2].trim(), fields.delivery_fee);
    assert.equal(match[3].trim(), fields.delivery_fee_status);
  }
});

test("whole-order fee stays unknown whenever any brand has COD", () => {
  assert.equal(calculateShippingFee(partialItems()), null);
  assert.equal(calculateShippingFee(partialItems(), 12000), 12000);
  assert.equal(calculateShippingFee([tile("KCC", 50), tile("동신", 50)]), 0);
  assert.equal(calculateShippingFee(partialItems(), undefined, "pickup"), 0);
  assert.equal(calculateShippingFee([tile("KCC", 50)], undefined, "quick"), null);
  assert.equal(calculateShippingFee([], undefined), null);
  for (const invalid of ["12000", -1, Infinity, NaN, {}]) {
    assert.equal(calculateShippingFee(partialItems(), invalid), null);
  }
});

test("invalid carrier values do not create unsupported parcel options", () => {
  for (const method of [null, undefined, "", "parcel", "typo", "constructor", "__proto__", {}, 1]) {
    assert.equal(normalizeDeliveryMethod(method), "auto");
    assert.equal(getShippingQuote(partialItems(), method).feeStatus, "partial_cod");
  }
});

test("legacy free_shipping selection becomes independent brand defaults", () => {
  assert.equal(normalizeDeliveryMethod("free_shipping"), "auto");
  assert.deepEqual(getShippingQuote(partialItems(), "free_shipping").groups.map(group => group.feeStatus), ["free", "cod"]);
});

test("absent delivery preferences default to auto", () => {
  assert.equal(DELIVERY_PREFERENCE_STORAGE_KEY, "checkout_delivery_preference_v2");
  assert.equal(resolveDeliveryPreference(null, null), "auto");
  assert.equal(resolveDeliveryPreference(undefined, undefined), "auto");
});

test("legacy cargo default migrates to brand-based auto", () => {
  const preference = resolveDeliveryPreference(null, "cargo");
  assert.equal(preference, "auto");
  assert.equal(getShippingQuote(partialItems(), preference).feeStatus, "partial_cod");
});

test("new explicit cargo overrides legacy automatic selection", () => {
  const preference = resolveDeliveryPreference("cargo", "free_shipping");
  assert.equal(preference, "cargo");
  assert.deepEqual(getShippingQuote(partialItems(), preference).groups.map(group => group.feeStatus), ["cod", "cod"]);
});

test("legacy custom services remain selected; legacy free becomes auto", () => {
  for (const method of ["quick", "kyungdong", "pickup"]) {
    assert.equal(resolveDeliveryPreference(null, method), method);
    assert.equal(getShippingQuote(partialItems(), resolveDeliveryPreference(null, method)).method, method);
  }
  assert.equal(resolveDeliveryPreference(null, "free_shipping"), "auto");
  assert.equal(resolveDeliveryPreference("free_shipping", "cargo"), "auto");
});

test("v2 preference takes precedence and invalid values normalize safely", () => {
  assert.equal(resolveDeliveryPreference("quick", "pickup"), "quick");
  assert.equal(resolveDeliveryPreference("auto", "quick"), "auto");
  assert.equal(resolveDeliveryPreference("invalid", "quick"), "auto");
  assert.equal(resolveDeliveryPreference(null, "invalid"), "auto");
});

test("direct order is computed only from the supplied order rows", () => {
  const cart = [tile("KCC", 50)];
  const direct = [tile("동신", 1)];
  assert.equal(getShippingQuote(cart).feeStatus, "free");
  assert.deepEqual(getShippingQuote(direct).groups.map(group => [group.brand, group.feeStatus]), [["동신", "cod"]]);
});

test("grouping and quoting never mutate caller rows", () => {
  const items = Object.freeze([Object.freeze(tile(" kcc ", "50")), Object.freeze(tile("동신", 20))]);
  groupItemsByShippingBrand(items);
  getShippingQuote(items);
  getShippingOrderFields(items);
  assert.deepEqual(items, [{ category: "데코타일", brand: " kcc ", quantity: "50" }, { category: "데코타일", brand: "동신", quantity: 20 }]);
});

test("brand key handling uses exact normalized identity without arbitrary aliases", () => {
  assert.equal(normalizeShippingBrand(" kcc "), "KCC");
  assert.equal(normalizeShippingBrand("LG"), "LG");
  assert.equal(normalizeShippingBrand("LX"), "LX");
  assert.equal(normalizeShippingBrand("기타"), null);
  const groups = groupItemsByShippingBrand([tile("constructor", 50), tile("__proto__", 50)]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.map(group => group.brand), ["CONSTRUCTOR", "__PROTO__"]);
});

test("December6 shipping notice and original 50-box threshold stay intact", () => {
  assert.equal(DECOTILE_FREE_SHIPPING_BOXES, 50);
  assert.equal(DECOTILE_NOTICE_TEXT, "동일 브랜드 데코타일 50평(50박스) 이상 주문 시 배송비 무료 혜택이 자동 적용됩니다.");
  assert.equal(SHIPPING_COD_NOTICE_TEXT, "대신화물 · 경동화물 · 택배 · 퀵 서비스의 배송비는 기본 착불입니다.");
});
