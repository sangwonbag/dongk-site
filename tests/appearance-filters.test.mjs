import test from "node:test";
import assert from "node:assert/strict";
import { COLOR_OPTIONS, PATTERN_OPTIONS, buildAppearanceIndex, getAppearance, filterAppearance, normalizeAppearance } from "../src/utils/appearanceFilters.mjs";

const catalog = [
  { brand: "KCC글라스", category: "데코타일", product_code: "NK20-4951", product_name: "유로 그레이", line: "그린", pattern_type: "스톤/대리석", color_family: "그레이" },
  { brand: "LX하우시스", category: "장판", product_code: "X1", product_name: "화이트 오크" },
  { brand: "다른브랜드", category: "장판", product_code: "X1", product_name: "블랙 콘크리트" },
  { brand: "LX하우시스", category: "벽지", product_code: "X1", product_name: "베이지 무지" },
];
const index = buildAppearanceIndex(catalog);
const gray = { brand: "KCC", category: "데코타일", code: "NK20-4951", name: "NK20-4951" };
const oak = { brand: "LX", category: "장판", code: "X1", name: "X1" };
const stone = { brand: "테스트", category: "데코타일", code: "S1", name: "그레이 스톤" };
test("brand/category-scoped metadata name: green lineup and generic inferred stone are excluded", () => {
  assert.deepEqual(getAppearance(gray, index), { color: "gray", patterns: [] });
});
test("same code in another category or manufacturer does not borrow metadata", () => {
  assert.deepEqual(getAppearance(oak, index), { color: "white", patterns: ["wood"] });
  assert.deepEqual(getAppearance({ ...oak, brand: "다른브랜드" }, index), { color: "black", patterns: ["concrete"] });
  assert.deepEqual(getAppearance({ ...oak, category: "벽지" }, index), { color: "beige", patterns: ["solid"] });
  assert.deepEqual(getAppearance({ ...oak, brand: "미확인" }, index), { color: null, patterns: [] });
});
test("SKU, generic sales copy, and square shape are not color or stone evidence", () => {
  assert.deepEqual(getAppearance({ code: "TS5548P", name: "TS5548P", shape: "사각", description: "화이트부터 블랙까지 다양한 스톤과 우드" }), { color: null, patterns: [] });
});
test("structured pattern and explicit names supported", () => {
  assert.deepEqual(getAppearance({ name: "베이지 헤링본", shape: "wood" }), { color: "beige", patterns: ["wood", "herringbone"] });
  assert.deepEqual(getAppearance({ name: "라임오크" }), { color: null, patterns: ["wood"] });
});
test("known collection names are excluded; conflicting colors remain unclassified", () => {
  assert.deepEqual(getAppearance({ name: "숲 그린 NK01", line: "숲 그린", code: "NK01" }), { color: null, patterns: [] });
  assert.equal(getAppearance({ name: "화이트 블랙" }).color, null);
});
test("AND intersection and unfiltered inventory", () => {
  const all = [gray, oak, stone];
  assert.deepEqual(filterAppearance(all, "gray", "all", index), [gray, stone]);
  assert.deepEqual(filterAppearance(all, "gray", "stone", index), [stone]);
  assert.deepEqual(filterAppearance(all, "all", "wood", index), [oak]);
  assert.deepEqual(filterAppearance(all, "white", "stone", index), []);
  assert.equal(filterAppearance(all, "all", "all", index), all);
});
test("unsupported URL values normalize to all", () => {
  assert.equal(normalizeAppearance("nonsense", COLOR_OPTIONS), "all");
  assert.equal(normalizeAppearance("gray", COLOR_OPTIONS), "gray");
  assert.equal(normalizeAppearance("wood", PATTERN_OPTIONS), "wood");
});
