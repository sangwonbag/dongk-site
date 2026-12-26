import test from "node:test";
import assert from "node:assert/strict";
import { findReorderProduct, validReorderQuantity, validQuoteQuantity, reorderUnitMatches, reorderStateOwned, unchangedReorder, combineReorderItems } from "../src/utils/reorder.mjs";
const old = { product_id:null, product_code:"TS5548P", brand:"KCC",category:"데코타일",spec:"457.2 × 457.2mm", unit:"BOX",quantity:3,unit_price:1,product_name:"TS5548P" };
const live = {id:10, product_code:"TS5548P", brands:{name:"KCC"},categories:{name:"데코타일"},is_active:true,size_text:"457.2x457.2mm",price:25000};
test("exact historical SKU and normalized size map to live price, not historical price",()=>assert.equal(findReorderProduct(old,[live]).price,25000));
test("ambiguous code, different brand, wrong dimension, inactive, old option are not silently substituted",()=>{
  for (const products of [[live,{...live,id:11}],[{...live,brands:{name:"동신"}}],[{...live,size_text:"600x600mm"}],[{...live,is_active:false}]]) assert.equal(findReorderProduct(old,products),null);
  assert.equal(findReorderProduct({...old, product_name:"TS5548P / 다른 규격"},[live]),null);
  assert.equal(findReorderProduct({...old,product_id:11},[live]),null);
  assert.equal(findReorderProduct({...old,product_id:10},[live,{...live,id:11}]).id,10);
});
test("valid quantity preserves whole boxes; decimal quote quantities not rounded or clamped",()=>{
  for(const n of [0,-1,"",NaN,1.5,1000001]) assert.equal(validReorderQuantity(n),false);
  assert.equal(validReorderQuantity("50"),true);
  assert.equal(validQuoteQuantity(1.5),true);
  assert.equal(validQuoteQuantity(1001),false);
});
test("unit conversion is conservative",()=>{
  assert.equal(reorderUnitMatches("박스","BOX"),true);
  assert.equal(reorderUnitMatches("평","BOX"),false);
  assert.equal(reorderUnitMatches("롤","m"),false);
  assert.equal(reorderUnitMatches("","BOX"),false);
});
test("checkout route is only restored for the exact logged-in customer",()=>{
  const state={purchaseMode:"reorder",reorderOwnerId:"sample-a",reorderItems:[old]};
  assert.equal(reorderStateOwned(state,{id:"sample-a",isLoggedIn:true}),true);
  assert.equal(reorderStateOwned(state,{id:"sample-b",isLoggedIn:true}),false);
  assert.equal(reorderStateOwned(state,null),false);
  assert.equal(reorderStateOwned({...state,reorderItems:[]},{id:"sample-a",isLoggedIn:true}),false);
});
test("checkout revalidation blocks changed price, SKU, specification, unit and invalid quantity",()=>{
  const entry={product_id:10,price:25000,code:"TS5548P",spec:"457.2x457.2mm",unit:"BOX",quantity:3};
  assert.equal(unchangedReorder(entry,{...entry}),true);
  for(const patch of [{price:26000},{product_id:11},{code:"TS5549P"},{spec:"600x600mm"},{unit:"평"}]) assert.equal(unchangedReorder(entry,{...entry,...patch}),false);
  assert.equal(unchangedReorder(entry,null),false);
  assert.equal(unchangedReorder({...entry,quantity:0},entry),false);
});

test("repeated identical SKU in historical lines is aggregated, never duplicated or silently dropped",()=>{
  const item={id:"10",price:27000};
  assert.deepEqual(combineReorderItems([{item,quantity:"2"},{item,quantity:"5"}]),[{...item,quantity:7}]);
  assert.equal(combineReorderItems([{item,quantity:2},{quantity:1}]),null);
  assert.equal(combineReorderItems([{item,quantity:1000000},{item,quantity:1}]),null);
});
