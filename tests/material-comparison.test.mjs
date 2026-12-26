import { test } from "node:test";
import assert from "node:assert/strict";
import { publicComparisonFacts, comparableEntries } from "../src/utils/sharedSamplebook.mjs";
test("only recorded public comparison facts are included", () => {
  const actual = publicComparisonFacts({code:"TS5548P", thickness:"3.0T", specs:{size:"457.2 × 457.2mm",packing:"16매/BOX"},price:27000,rawPrice:22000});
  assert.deepEqual(actual,{code:"TS5548P",thickness:"3.0T",size:"457.2 × 457.2mm",packing:"16매/BOX"});
});
test("fallbacks retain legitimate values; missing and invalid values are not invented", () => {
  assert.deepEqual(publicComparisonFacts({product_code:"  AH726 ", thickness:" ", specs:{thickness:3,size:{},packing:null},spec:"600 × 600",unit:"BOX"}),{code:"AH726",thickness:"3",size:"600 × 600",packing:"BOX"});
  assert.deepEqual(publicComparisonFacts(null),{code:"",thickness:"",size:"",packing:""});
});
test("catalogs and unavailable entries are excluded from comparison", () => {
  const product={ref:"p:1",type:"p"};
  assert.deepEqual(comparableEntries([product,{ref:"b:1",type:"b"},{type:"p",error:true},{type:"p",missing:true},null]),[product]);
});
