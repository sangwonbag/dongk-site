import test from "node:test";
import assert from "node:assert/strict";
import {
  splitReorderRows, createReorderDraft, restoreReorderRows, validReorderDraft,
  returnReorderDraft, rememberReorderDraft, reorderQuoteItems, validReorderQuantity
} from "../src/utils/reorder.mjs";
import {
  validQuoteQuantity, quotePayloadItems, seedQuoteItems, stepQuoteQuantity,
  QUOTE_QUANTITY_ERROR
} from "../src/utils/quickOrder.mjs";

const owner = "sample-user";
const old = { id:"r1", product_name:"KCC 센스타일", product_code:"TS5548P", quantity:3, unit:"BOX", unit_price:9000 };
const item = { id:"A", product_id:1, name:"판매 중", brand:"KCC", price:27000, code:"TS5548P", unit:"BOX" };
const ready = { old, item, selected:true, quantity:"4" };
const pending = { old:{...old,id:"r2",product_name:"견적 문의",product_code:"TEST-B"}, selected:true, quantity:"2.25", reason:"견적 필요" };
const order = {id:"prior-order",order_items:[old,pending.old]};
test("mixed purchase, remaining-only quotation and full quotation use separate selections",()=>{
  const split = splitReorderRows([ready,pending,{...ready,selected:false,quantity:""}]);
  assert.deepEqual(split.checkoutItems.map(i=>[i.code,i.quantity]),[["TS5548P",4]]);
  const quote = rows => quotePayloadItems(seedQuoteItems({quoteItems:reorderQuoteItems(order.id,rows)},[{id:"unrelated"}]));
  assert.deepEqual(quote(split.needsQuote).map(i=>[i.code,i.quantity]),[["TEST-B",2.25]]);
  assert.deepEqual(quote(split.selected).map(i=>[i.code,i.quantity]),[["TS5548P",4],["TEST-B",2.25]]);
  assert.ok(quote(split.selected).every(i=>i.unit_price===0));
  assert.equal(splitReorderRows([pending]).checkoutItems,null);
  assert.equal(splitReorderRows([]).checkoutItems,null);
});
test("checkout to quotation preserves 1001, exact decimals and the supported 1 million boundary",()=>{
  for(const quantity of [0.01,"0.29",1.25,1001,99999,100000,100001,999999.99,1000000]){
    assert.equal(validQuoteQuantity(quantity),true);
    const selected = seedQuoteItems({quoteItems:[{...item,quantity}]},[]);
    assert.equal(quotePayloadItems(selected)[0].quantity,Number(quantity));
  }
  assert.equal(stepQuoteQuantity(2.01,-1),1.01);
  assert.equal(stepQuoteQuantity(9.29,1),10.29);
  assert.equal(stepQuoteQuantity(0.01,-1),0.01);
  assert.equal(stepQuoteQuantity(999999.99,1),999999.99);
});
test("overprecision and invalid input never round or silently become a single box",()=>{
  for(const quantity of ["",0,-1,"1.234","0.001",1000001,"Infinity","1e309"]){
    assert.equal(validQuoteQuantity(quantity),false);
    const seeded = seedQuoteItems({quoteItems:[{...item,quantity}]},[]);
    assert.throws(()=>quotePayloadItems(seeded),{message:QUOTE_QUANTITY_ERROR});
    const split=splitReorderRows([ready,{...pending,quantity}]);
    assert.equal(split.invalid,true);
    assert.equal(split.checkoutItems,null);
  }
});
test("over-limit SKU or fractional quantity goes to quote, unrelated eligible items still proceed",()=>{
  assert.equal(validReorderQuantity(100000),true);
  assert.equal(validReorderQuantity(100001),false);
  const other={...ready,item:{...item,id:"C"}};
  for(const lines of [[{...ready,quantity:"100001"}],[{...ready,quantity:"0.25"}],[{...ready,quantity:"80000"},{...ready,quantity:"30000"}]]){
    const split=splitReorderRows([other,...lines]);
    assert.deepEqual(split.checkoutItems.map(i=>i.id),["C"]);
    assert.equal(split.needsQuote.length,lines.length);
  }
});
test("checkout quote retains repeated line ids with independently editable quantities",()=>{
  const source=[{...item,quantity:3},{...item,quantity:5}];
  const lines=seedQuoteItems({quoteItems:source},[]);
  assert.equal(new Set(lines.map(i=>i.id)).size,2);
  assert.deepEqual(quotePayloadItems(lines).map(i=>[i.product_id,i.quantity]),[[1,3],[1,5]]);
  assert.deepEqual(source.map(i=>i.id),["A","A"]);
});
test("route and browser back restore original line selections, never old prices",()=>{
  const draft=createReorderDraft(owner,order.id,[{...ready,quantity:"1001"},{...pending,selected:false}]);
  assert.equal("price" in draft.lines[0],false);
  assert.equal("old" in draft.lines[0],false);
  rememberReorderDraft("history-entry-1",draft);
  assert.equal(returnReorderDraft({key:"history-entry-1"},owner,[order]),draft);
  assert.equal(returnReorderDraft({key:"history-entry-2"},owner,[order]),null);
  assert.equal(returnReorderDraft({state:{reorderDraft:draft}},owner,[order]),draft);
  assert.equal(returnReorderDraft({key:"history-entry-1"},"another-user",[order]),null);
  const changed=[pending,{old,item:{...item,price:29000}}];
  const restored=restoreReorderRows(changed,draft,owner,order);
  assert.equal(restored[0].selected,false);
  assert.equal(restored[1].quantity,"1001");
  assert.equal(restored[1].item.price,29000);
  assert.equal(validReorderDraft(draft,owner,order,draft.savedAt+7200001),false);
  assert.equal(validReorderDraft(draft,owner,{...order,id:"other-order"}),false);
  assert.equal(validReorderDraft(draft,owner,{...order,order_items:[old]}),false);
  assert.equal(validReorderDraft({...draft,lines:[draft.lines[0],draft.lines[0]]},owner,order),false);
});
