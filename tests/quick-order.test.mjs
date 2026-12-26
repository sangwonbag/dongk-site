import test from "node:test";
import assert from "node:assert/strict";
import { quoteItem, mergeQuoteItems, seedQuoteItems, quotePayloadItems, receiverForDelivery, checkoutFieldError, isUncertainOrderError, getPendingAttempt, setPendingAttempt, clearPendingAttempt, paymentState } from "../src/utils/quickOrder.mjs";
const cart = [{id: "1", name: "KCC", code: "TS5548P", category:"데코타일", unit:"박스", quantity: 3, price: 27500}];
test("product quote does not import or modify purchase cart", () => {
  const items = seedQuoteItems({selectedProduct:{id:"2", name:"LX", unit:"롤",quantity:2}},cart);
  assert.deepEqual(items.map(x=>x.id),["2"]);
  assert.equal(cart[0].quantity,3);
});
test("explicit shared selection is authoritative, cannot import unrelated cart", () => {
  assert.deepEqual(seedQuoteItems({quoteItems:[]},cart),[]);
  assert.deepEqual(seedQuoteItems({quoteItems:[{id:"5",unit:"박스",quantity:2}]},cart).map(x=>x.id),["5"]);
});
test("cart quote retains quantities, strips private pricing, doesn't mutate cart", () => {
  const selected = seedQuoteItems({fromCart:true},cart);
  assert.equal(selected[0].quantity,3);
  assert.equal(selected[0].unit,"박스");
  assert.equal("price" in selected[0],false);
  selected[0].quantity=5;
  assert.equal(cart[0].quantity,3);
  assert.equal(quotePayloadItems(selected)[0].unit_price,0);
});
test("duplicate material selection and invalid qty handled safely", () => {
  assert.equal(mergeQuoteItems([], [...cart,...cart]).length,1);
  assert.equal(quoteItem({id:"x",quantity:-1}).quantity,"-1");
  assert.equal(quoteItem({id:"x",quantity:99999}).quantity,99999);
  assert.equal(quoteItem({name:"catalogue"}),null);
});
test("pickup doesn't require personal delivery address; delivery does", () => {
  const receiver={name:"테스트",phone:"01012345678",address:"",email:""};
  assert.equal(checkoutFieldError(receiver,true,true,true),null);
  assert.equal(checkoutFieldError(receiver,false,true,true).id,"customer_address");
  assert.equal(receiverForDelivery(receiver,true,"office").address,"office");
  assert.equal(receiver.address,"");
  assert.equal(checkoutFieldError({...receiver,address:"배송지"},false,true,true),null);
});
test("required agreements and contact fields remain mandatory", () => {
  const receiver={name:"테스트",phone:"01012345678",address:"배송지"};
  assert.equal(checkoutFieldError(receiver,false,false,true).id,"checkout-agree-terms");
  assert.equal(checkoutFieldError(receiver,false,true,false).id,"checkout-agree-privacy");
  assert.equal(checkoutFieldError({...receiver,phone:"12"},false,true,true).id,"customer_phone");
  assert.equal(checkoutFieldError({...receiver,email:"wrong"},false,true,true).id,"customer_email");
});
test("pending order markers are scoped to user and block uncertain retry", () => {
  const map=new Map();const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  setPendingAttempt(storage,"A");assert.equal(getPendingAttempt(storage,"A"),true);
  assert.equal(getPendingAttempt(storage,"B"),false);clearPendingAttempt(storage,"B");assert.equal(getPendingAttempt(storage,"A"),true);
  clearPendingAttempt(storage,"A");assert.equal(getPendingAttempt(storage,"A"),false);
  assert.equal(isUncertainOrderError(new Error("요청 시간 초과")),true);
  assert.equal(isUncertainOrderError(new Error("연결 시간이 초과되었습니다")),true);
  assert.equal(isUncertainOrderError(new Error("failed to fetch")),true);
  assert.equal(isUncertainOrderError(new Error("가격 오류")),false);
});
test("payment status supports mapped Korean / raw English, never requests duplicate payment", () => {
  for (const status of ["paid","입금완료"]) { const x=paymentState(status);assert.equal(x.paid,true);assert.equal(x.pending,false); }
  for (const status of ["unpaid","미입금","입금대기"]) assert.equal(paymentState(status).pending,true);
  for (const status of ["partial","부분입금","refunded","환불","unknown",""]) assert.equal(paymentState(status).pending,false);
  assert.equal(paymentState("unpaid",true).label,"방문결제 대기");
});
