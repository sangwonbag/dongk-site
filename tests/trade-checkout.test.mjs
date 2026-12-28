import test from "node:test";
import assert from "node:assert/strict";
import { getItemUnitPrice, getSupplyPrice, includedAmounts } from "../src/utils/orderPricing.mjs";
import { recentDeliveries, koreaClock, deliveryDateError } from "../src/utils/checkoutDelivery.mjs";
import { getShippingQuote } from "../src/utils/shippingUtils.js";
import { checkoutFieldError } from "../src/utils/quickOrder.mjs";

const tile = { code:"TS5548P", category:"데코타일", brand:"KCC", price:27000, quantity:1 };
test("direct purchase requires a registered price, ignoring hidden and historical prices", () => {
  assert.equal(getSupplyPrice({ price: "27,000.00원" }), 27000);
  assert.equal(getSupplyPrice({ rawPrice: 27000, unit_price: 27000 }), 0);
  for (const price of [0, null, -100, "미정", "27000.50", "27,000~29,000"]) {
    assert.equal(getSupplyPrice({price, rawPrice:27000}), 0);
  }
});

test("VAT enters the checkout once, without a surcharge", () => {
  for (const [qty, gross] of [[1,29700],[2,59400],[50,1485000]]) {
    const line = { ...tile, quantity:qty };
    assert.equal(getItemUnitPrice(line) * qty, gross);
    assert.deepEqual(includedAmounts(gross), { supply:27000*qty, vat:2700*qty, gross });
  }
  assert.equal(getItemUnitPrice({unit_price:"27,000원"}),29700);
  assert.equal(getItemUnitPrice({price:"27000.00"}),29700);
  assert.equal(getItemUnitPrice({price:0,unit_price:27000}),0);
  for (const price of [null, undefined, -1, "상담 문의", "2만7천", "27,00", "", "27,000~29,000"]) {
    assert.equal(getItemUnitPrice({...tile, price}),0);
  }
});
test("retain catalog volume price without assigning a price to quote-only lines", () => {
  const item = {brand:"서울",line:"소폭",price:80000};
  assert.equal(getItemUnitPrice(item,9),88000);
  assert.equal(getItemUnitPrice(item,10),80300);
  assert.equal(getItemUnitPrice({...item,price:0},10),0);
});
test("shipping is separate for each brand and independent from item totals", () => {
  assert.equal(getShippingQuote([{...tile,quantity:49}]).feeStatus,"cod");
  assert.equal(getShippingQuote([{...tile,quantity:50}]).feeStatus,"free");
  assert.equal(getShippingQuote([{...tile,quantity:50},{...tile,brand:"동신"}]).feeStatus,"partial_cod");
  assert.equal(getShippingQuote([tile],"pickup").feeAmount,0);
  assert.equal(getShippingQuote([tile],"quick").feeAmount,null);
});
test("recent sites exclude pickup, canceled orders, duplicates, invalid contact and private fields", () => {
  const site = {address:"가상로 10",address_detail:"101호",customer_name:"예시",phone:"010-0000-0000",memo:"비공개",delivery_date:"2026-01-01"};
  const sites = recentDeliveries([{...site,status:"취소",address:"취소주소"},{...site,address:"사무실"},
    {...site,delivery_method:"pickup"},{...site,phone:"123"},site,{...site,address:"(12345) 가상로 10"},
    {...site,address:"두번째"},{...site,address:"세번째"},{...site,address:"네번째"}],"사무실");
  assert.equal(sites.length,3);
  assert.deepEqual(sites[0],{address:"가상로 10",address_detail:"101호",name:"예시",phone:"010-0000-0000"});
  assert.equal(sites[1].address,"두번째");
});
test("delivery window respects the Korean date, time and optional pickup appointment", () => {
  const now = new Date("2026-12-26T23:59:00Z");
  assert.deepEqual(koreaClock(now),{date:"2026-12-27",time:"08:59"});
  assert.equal(deliveryDateError({delivery_date:"2026-12-26"},now).id,"customer_delivery_date");
  assert.equal(deliveryDateError({delivery_date:"2026-12-27",delivery_time:"08:30"},now).id,"customer_delivery_time");
  assert.equal(deliveryDateError({delivery_date:"2026-12-27",delivery_time:"09:00"},now),null);
  assert.equal(deliveryDateError({},now),null);
});
test("invalid contacts are caught before placing an order", () => {
  for (const phone of ["123", "1234567890123456", "010-abc-1234-1234"]) {
    assert.equal(checkoutFieldError({phone,name:"거래처"},true,true,true).id,"customer_phone");
  }
});
