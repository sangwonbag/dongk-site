import assert from "node:assert/strict";
import test from "node:test";
import { billingView, customerOrder, won, matchingOrders, buyerNote } from "../src/services/customerBilling.mjs";

const base = {
  status: "submitted", payment_status: "unpaid", payment_method: "bank_transfer",
  total_amount: 100000, final_billing_amount: 100000, total_paid_amount: 0,
  outstanding_balance: 100000, extra_charge_amount: 0, extra_discount_amount: 0,
  billing_verified: true
};
const view = changes => billingView({ ...base, ...changes });
test("VAT-inclusive amounts are copied without a surcharge, including adjustments and partial deposits", () => {
  assert.equal(view({}).due, 100000);
  const raw = {...base, payment_status: "partial", total_paid_amount: 30000, outstanding_balance: 70000};
  const row = customerOrder(raw, {...base, payment_method: "계좌이체", payment_status: "부분입금"});
  const bill = billingView(row);
  assert.equal(bill.transfer, true);
  assert.equal(bill.paid, 30000);
  assert.equal(bill.due, 70000);
  const adjusted = view({extra_charge_amount:5000, extra_discount_amount:15000, final_billing_amount:90000, outstanding_balance:90000});
  assert.equal(adjusted.total, 90000);
  assert.equal(adjusted.due, 90000);
});
test("a zero balance is authoritative even on a full discount", () => {
  const zero = customerOrder({...base, extra_discount_amount:100000, final_billing_amount:0, outstanding_balance:0},base);
  assert.equal(billingView(zero).total, 0);
  assert.equal(won(billingView(zero).due), "0원");
  assert.ok(!billingView(zero).transfer);
});
test("unknown or conflicting records never request payment", () => {
  for (const changes of [{billing_verified:false},{billing_verified:undefined},{final_billing_amount:null},
    {outstanding_balance:-1},{outstanding_balance:80000},{total_paid_amount:30000},{payment_status:"partial"},
    {status:"취소"},{status:"cancelled"},{payment_status:"환불"},{payment_status:"refunded"},
    {status:"completed"},{status:"unknown"},{payment_status:"unknown"},{payment_status:"paid"},
    {payment_status:"입금완료", total_paid_amount:100000, outstanding_balance:0}]) {
    const bill = view(changes);
    assert.ok(!bill.transfer && !bill.visit, JSON.stringify(changes));
  }
  assert.ok(!billingView(customerOrder({...base,payment_method:"card"},base)).transfer);
  assert.ok(!billingView(customerOrder({payment_method:"bank_transfer"},base)).transfer);
});
test("a store order restored from its memo never exposes transfer details", () => {
  const row = customerOrder(base, {...base,payment_method:"동경바닥재 방문결제"});
  assert.equal(billingView(row).visit,true);
  assert.equal(billingView(row).transfer,false);
  assert.equal(billingView(row).due,100000);
});

test("reorder search normalizes SKU and address, only showing verified outstanding orders in the balance filter", () => {
  const a = {...base,address:"경기 하남시 예시로 1",order_items:[{product_code:"TS 5548P"}]};
  const rows = [a,{...a,status:"cancelled"},{...a,payment_status:"paid",outstanding_balance:0,total_paid_amount:100000},{...a,billing_verified:false}];
  assert.equal(matchingOrders(rows,"ts-5548",false).length,4);
  assert.deepEqual(matchingOrders(rows,"하남시예시",true),[a]);
  assert.equal(matchingOrders(rows,"없는품번",false).length,0);
});
test("show customer note separately from generated checkout tags", () => {
  assert.equal(buyerNote("[현장정보] 내용\n[요청사항] 도착 전 연락"), "도착 전 연락");
  assert.equal(buyerNote("[요청사항] 없음"), "");
  assert.equal(buyerNote("이전 요청"), "이전 요청");
});
