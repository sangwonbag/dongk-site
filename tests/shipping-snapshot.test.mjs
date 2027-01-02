import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { addCartQuantities, checkedCheckoutLines } from "../src/utils/checkoutLines.mjs";
import { getItemUnitPrice } from "../src/utils/orderPricing.mjs";
import { customerOrder } from "../src/services/customerBilling.mjs";
import { getShippingQuote, getShippingOrderFields } from "../src/utils/shippingUtils.js";
import {
  SHIPPING_SNAPSHOT_TAG,
  packShippingMemo,
  readShippingMemo,
  getStoredShippingGroups,
  getStoredShippingSummary
} from "../src/utils/shippingSnapshot.js";

const tile = (brand, quantity, extra = {}) => ({
  id: `${brand}-${quantity}`, code: "001", name: `${brand} 데코타일`, category: "데코타일",
  brand, quantity, price: 25000, ...extra
});
const mixedItems = [tile("KCC", 50), tile("동신", 20)];
const mixedGroups = () => getShippingQuote(mixedItems).groups;
const singleGroups = () => getShippingQuote([tile("KCC", 50)]).groups;
const clone = value => JSON.parse(JSON.stringify(value));
const asMemo = groups => `${SHIPPING_SNAPSHOT_TAG} ${JSON.stringify({version:1,thresholdBoxes:50,groups})}`;

for (const userMemo of ["", "  요청사항  ", "첫 줄\n둘째 줄\n", "\r\n원본\r\n", "한글 😀 \\\" 테스트", "[배송방식] 사용자가 쓴 문장\n[관리자 메모] 요청"] ) {
  test(`snapshot preserves exact original memo: ${JSON.stringify(userMemo)}`, () => {
    const stored = packShippingMemo(userMemo, mixedGroups());
    const parsed = readShippingMemo(stored);
    assert.equal(parsed.valid, true);
    assert.equal(parsed.cleanMemo, userMemo);
    assert.equal(parsed.groups.length, 2);
    assert.equal(parsed.groups[0].method, "free_shipping");
    assert.equal(parsed.groups[1].method, "cargo");
  });
}

test("serialized item references are whitelisted; arbitrary source fields are absent", () => {
  const groups = getShippingQuote([tile("KCC", 50, {
    description: "never serialize this description",
    internal_cost: 100,
    image: "private-image-data",
    secret_metadata: "not-a-real-secret"
  })]).groups;
  const stored = packShippingMemo("요청", groups);
  assert.equal(stored.includes("secret_metadata"), false);
  assert.equal(stored.includes("internal_cost"), false);
  assert.equal(stored.includes("private-image-data"), false);
  const parsed = readShippingMemo(stored).groups[0];
  assert.equal("items" in parsed, false);
  assert.deepEqual(Object.keys(parsed.itemRefs[0]), ["index", "id", "code", "name", "quantity"]);
  assert.equal(parsed.itemRefs[0].quantity, 50);
});

test("packing an already packed memo replaces metadata without duplicating it", () => {
  const first = packShippingMemo("원본\n", singleGroups());
  const second = packShippingMemo(first, mixedGroups());
  assert.equal(second.split(SHIPPING_SNAPSHOT_TAG).length - 1, 1);
  assert.equal(readShippingMemo(second).cleanMemo, "원본\n");
  assert.equal(readShippingMemo(second).groups.length, 2);
});

test("mixed free/COD state survives serialization with separated brands", () => {
  const summary = getStoredShippingSummary({memo:packShippingMemo("", mixedGroups())});
  assert.equal(summary.feeStatus, "partial_cod");
  assert.equal(summary.feeAmount, null);
  assert.equal(summary.method, "split");
  assert.equal(summary.allFree, false);
  assert.deepEqual(summary.groups.map(group => [group.brand, group.feeStatus]), [["KCC", "free"], ["동신", "cod"]]);
});

test("two free brands remain two separately saved shipments", () => {
  const groups = getShippingQuote([tile("KCC", 50), tile("동신", 50)]).groups;
  const summary = getStoredShippingSummary({memo:packShippingMemo("", groups)});
  assert.equal(summary.groups.length, 2);
  assert.equal(summary.feeStatus, "free");
  assert.equal(summary.feeLabel, "0원 (브랜드별 무료배송)");
});

test("unidentified brands remain separate item shipments", () => {
  const groups = getShippingQuote([tile(null, 50), tile(undefined, 50)]).groups;
  const decoded = readShippingMemo(packShippingMemo("", groups)).groups;
  assert.deepEqual(decoded.map(group => group.id), ["unknown:0", "unknown:1"]);
  assert.equal(decoded.every(group => group.method === "cargo"), true);
});

for (const method of ["auto", "cargo", "kyungdong", "quick", "pickup"]) {
  test(`stored and live summary agree for shared service ${method}`, () => {
    const live = getShippingQuote(mixedItems, method);
    const stored = getStoredShippingSummary({memo:packShippingMemo("", live.groups)});
    assert.equal(stored.method, live.method);
    assert.equal(stored.methodLabel, live.methodLabel);
    assert.equal(stored.feeStatus, live.feeStatus);
    assert.equal(stored.feeLabel, live.feeLabel);
    assert.equal(stored.feeAmount, live.feeAmount);
  });
}

const corruptionCases = [
  ["free below threshold", groups => {groups[0].decotileBoxes=49;groups[0].eligible=false;}],
  ["fee amount contradicts free", groups => {groups[0].feeAmount=1000;}],
  ["COD claims a free fee status", groups => {groups[0].method="cargo";groups[0].feeAmount=null;}],
  ["unsupported per-group split method", groups => {groups[0].method="split";}],
  ["brand does not match group id", groups => {groups[0].brand="동신";}],
  ["unknown brand granted free delivery", groups => {groups[0].brand=null;groups[0].id="unknown:0";}],
  ["eligible boxes exceed recorded item quantities", groups => {groups[0].itemRefs[0].quantity=1;}],
  ["invalid item index", groups => {groups[0].itemRefs[0].index=-1;}],
  ["duplicate group", groups => {groups.push(clone(groups[0]));}],
  ["duplicate item across brand groups", groups => {groups.push({...clone(groups[0]),id:"brand:동신",brand:"동신"});}],
  ["non-finite group quantity", groups => {groups[0].decotileBoxes=Infinity;}]
];
for (const [name, corrupt] of corruptionCases) {
  test(`corrupt metadata is never displayed as free: ${name}`, () => {
    const groups = clone(readShippingMemo(packShippingMemo("", singleGroups())).groups);
    corrupt(groups);
    const memo=asMemo(groups)+"\n원본 사용자 메모";
    const parsed=readShippingMemo(memo);
    assert.equal(parsed.valid, false);
    assert.equal(parsed.cleanMemo, "원본 사용자 메모");
    const summary=getStoredShippingSummary({memo,delivery_fee_status:"free",delivery_fee:"0원"});
    assert.equal(summary.feeStatus, "unconfirmed");
    assert.equal(summary.feeAmount, null);
  });
}

for (const reservedLine of [
  `${SHIPPING_SNAPSHOT_TAG} {not-json}`,
  '[동경배송그룹:v2] {"version":2,"groups":[]}',
  `${SHIPPING_SNAPSHOT_TAG} {"version":99,"groups":[]}`,
  `${SHIPPING_SNAPSHOT_TAG} {"version":1,"thresholdBoxes":30,"groups":[]}`,
  `${SHIPPING_SNAPSHOT_TAG} {"version":1,"thresholdBoxes":50,"groups":[]}`,
  `${SHIPPING_SNAPSHOT_TAG} {"version":1}\n${SHIPPING_SNAPSHOT_TAG} {"version":1}`
]) {
  test(`malformed or unsupported snapshot is stripped: ${reservedLine}`, () => {
    const raw=reservedLine+"\n공개 메모";
    const parsed=readShippingMemo(raw);
    assert.equal(parsed.hasSnapshot,true);
    assert.equal(parsed.valid,false);
    assert.equal(parsed.cleanMemo,"공개 메모");
    assert.equal(parsed.cleanMemo.includes("groups"),false);
    assert.equal(getStoredShippingSummary({memo:raw,delivery_fee_status:"free"}).feeStatus,"unconfirmed");
  });
}

test("explicit validated groups take precedence over a missing raw memo", () => {
  const groups=readShippingMemo(packShippingMemo("",mixedGroups())).groups;
  assert.equal(getStoredShippingGroups({shipping_groups:groups}).length,2);
  assert.equal(getStoredShippingSummary({shipping_groups:groups,memo:"사용자 메모"}).feeStatus,"partial_cod");
});

test("legacy numeric shipping_fee=0 is not evidence of free delivery", () => {
  assert.equal(getStoredShippingSummary({shipping_fee:0}).feeStatus,"unconfirmed");
  assert.equal(getStoredShippingSummary({delivery_fee:"0원",delivery_fee_status:"unconfirmed"}).feeAmount,null);
});

test("legacy explicit saved statuses remain readable", () => {
  assert.equal(getStoredShippingSummary({delivery_method:"pickup",delivery_fee_status:"free"}).feeLabel,"0원 (직접 수령)");
  assert.equal(getStoredShippingSummary({delivery_method:"free_shipping",delivery_fee_status:"free"}).feeLabel,"0원 (무료배송)");
  assert.equal(getStoredShippingSummary({delivery_method:"cargo",delivery_fee_status:"cod"}).feeStatus,"cod");
});

test("invalid mapped metadata cannot be rescued by a stale global free field", () => {
  assert.equal(getStoredShippingSummary({shipping_groups:[],shipping_snapshot_status:"invalid",delivery_fee_status:"free"}).feeStatus,"unconfirmed");
});

// Execute the actual service module with in-memory DB/auth boundaries.
// No React, Supabase network request, external order, email or notification runs.
const serviceSource=readFileSync(new URL("../src/services/orderService.js",import.meta.url),"utf8")
  .replace(/^import[^\n]*\n/gm,"")
  .replace(/^export\s+/gm,"");
const makeMockService=(hasShippingColumns,trafficFields={})=>{
  const writes=[];
  const supabase={rpc(name,{p_header,p_items}){
    assert.equal(name,'dk_create_customer_order');
    writes.push({table:"orders",payload:clone(p_header)},{table:"order_items",payload:clone(p_items)});
    return Promise.resolve({data:{id:"mock-order",...clone(p_header),order_items:clone(p_items)},error:null});
  }};
  const api=vm.runInNewContext(serviceSource+"\n({createOrder,mapOrderToKo});",{
    supabase,
    customerOrder,
    trafficInsertFields:()=>trafficFields,
    requireCustomerOrderIdentity:async()=>"00000000-0000-4000-8000-000000000001",
    formatFlooringProductName:item=>item.name,
    getProductUnit:()=>"평",
    getShippingOrderFields,
    packShippingMemo,
    readShippingMemo,
    getStoredShippingGroups,
    getStoredShippingSummary,
    setTimeout:()=>0,
    clearTimeout:()=>{},
    console
  });
  return {...api,writes};
};

for (const hasShippingColumns of [true,false]) {
  test(`actual order service round-trip, shipping columns=${hasShippingColumns}`, async()=>{
    const service=makeMockService(hasShippingColumns);
    const forged={
      name:"테스트",phone:"01000000000",address:"테스트 주소",memo:"원본 사용자 메모",
      shipping_preference:"auto",
      delivery_method:"free_shipping",delivery_fee_status:"free",delivery_fee:"0원",
      shipping_groups:singleGroups(),freight_branch_name:"테스트 지점",
      freight_branch_address:"서울 테스트로 1",freight_branch_phone:"0200000000"
    };
    const original=clone(forged);
    const result=await service.createOrder({cartItems:mixedItems,customer:forged,paymentMethod:"계좌이체"});
    assert.deepEqual(forged,original,"caller customer object must not be mutated");
    assert.equal(service.writes.length,2);
    const header=service.writes.find(write=>write.table==="orders").payload;
    assert.equal("dk_traffic_visit_input" in header,false,"nonconsenting customers have no tracking field");
    assert.equal("shipping_groups" in header,false,"no unknown DB column is written");
    assert.equal(readShippingMemo(header.memo).valid,true);
    assert.equal(readShippingMemo(header.memo).groups.length,2);
    // The production DB stores the validated shipping snapshot in memo; customer
    // submission must not rely on raw table schema reads or optional columns.
    assert.equal("delivery_method" in header,false);
    assert.equal(result.delivery_fee_status,"cod");
    assert.equal(result.delivery_fee,"일부 착불");
    assert.equal(result.free_shipping_eligible,false);
    assert.equal(result.free_shipping_brand,null);
    assert.equal(result.free_shipping_area,0);
    assert.equal(result.shipping_groups.length,2);
    assert.equal(result.shipping_groups[0].feeStatus,"free");
    assert.equal(result.shipping_groups[1].feeStatus,"cod");
    assert.equal(result.freight_branch_name,"테스트 지점");
    assert.equal(result.freight_branch_address,"서울 테스트로 1");
    assert.equal(result.freight_branch_phone,"0200000000");
    assert.equal(result.memo.includes(SHIPPING_SNAPSHOT_TAG),false);
    assert.equal(result.memo,"원본 사용자 메모");
    assert.equal(getStoredShippingSummary(result).feeStatus,"partial_cod");
    const mappedAgain=service.mapOrderToKo(result);
    assert.equal(mappedAgain.shipping_groups.length,2);
    assert.equal(mappedAgain.delivery_fee_status,"cod");
    assert.equal(mappedAgain.memo,result.memo);
    assert.equal(getStoredShippingSummary(mappedAgain).feeStatus,"partial_cod");
  });
}

for (const method of ["cargo","kyungdong","quick","pickup"]) {
  test(`service honors legacy explicit service without shipping_preference: ${method}`,async()=>{
    const service=makeMockService(true);
    const result=await service.createOrder({cartItems:mixedItems,customer:{name:"테스트",phone:"01000000000",address:"주소",memo:"",delivery_method:method},paymentMethod:"계좌이체"});
    assert.equal(result.shipping_groups.every(group=>group.method===method),true);
    assert.equal(result.delivery_fee_status,method==="pickup"?"free":"cod");
  });
}

test("service mapping rejects corrupted raw snapshot even with forged all-free fields",()=>{
  const service=makeMockService(true);
  const mapped=service.mapOrderToKo({id:"corrupt",memo:`${SHIPPING_SNAPSHOT_TAG} broken-json\n남길 메모`,delivery_method:"free_shipping",delivery_fee_status:"free",shipping_groups:singleGroups(),total_amount:0});
  assert.equal(mapped.shipping_snapshot_status,"invalid");
  assert.equal(mapped.shipping_groups.length,0);
  assert.equal(mapped.delivery_fee_status,"unconfirmed");
  assert.equal(mapped.memo,"남길 메모");
  assert.equal(getStoredShippingSummary(mapped).feeStatus,"unconfirmed");
});

for (const hasShippingColumns of [true, false]) {
  test(`service retains original memo whitespace and user-written shipping tags, columns=${hasShippingColumns}`, async () => {
    const service=makeMockService(hasShippingColumns);
    const memo="  첫 줄\r\n[배송방식] 이 줄은 사용자 요청입니다\n마지막 줄  \n";
    const result=await service.createOrder({cartItems:mixedItems,customer:{name:"테스트",phone:"01000000000",address:"주소",memo,shipping_preference:"auto"},paymentMethod:"계좌이체"});
    assert.equal(result.memo,memo);
    assert.equal(result.shipping_groups.length,2);
    assert.equal(result.delivery_fee_status,"cod");
  });
}

test("old comma-separated freight branch records remain readable", () => {
  const service=makeMockService(false);
  const result=service.mapOrderToKo({id:"legacy-branch",memo:"요청\n[배송방식] 대신화물 지점 배송 | 배송비: 착불 (cod)\n[대신화물지점] 테스트 지점 (서울 주소, 0200000000)",total_amount:0});
  assert.equal(result.freight_branch_name,"테스트 지점");
  assert.equal(result.freight_branch_address,"서울 주소");
  assert.equal(result.freight_branch_phone,"0200000000");
});

test("optional consent-based visit ID is passed with the order header only",async()=>{
  const visit="11111111-1111-4111-8111-111111111111";
  const service=makeMockService(true,{dk_traffic_visit_input:visit});
  await service.createOrder({cartItems:mixedItems,customer:{name:"테스트",phone:"01000000000",address:"테스트 주소",shipping_preference:"auto"},paymentMethod:"계좌이체"});
  assert.equal(service.writes.find(w=>w.table==="orders").payload.dk_traffic_visit_input,visit);
  assert.ok(service.writes.find(w=>w.table==="order_items").payload.every(item=>!("dk_traffic_visit_input" in item)));
});

for (const [label, rows, fees, gross] of [
  ["whole decimal", [tile("KCC", "50.0")], ["free"], 1375000],
  ["combined", [tile("KCC", "30.0"), tile("KCC", 20)], ["free"], 1375000],
  ["split", [tile("KCC", 30), tile("동신", "20.00")], ["cod", "cod"], 1375000],
  ["partial", [tile("KCC", " 50.00 "), tile("동신", "20")], ["free", "cod"], 1925000]
]) {
  test("restored cart to mocked order: " + label, async () => {
    const restored = clone(rows);
    const displayed = restored.reduce((sum, item) =>
      sum + getItemUnitPrice(item) * Number(item.quantity), 0);
    assert.equal(displayed, gross);
    assert.deepEqual(getShippingQuote(restored).groups.map(g => g.feeStatus), fees);
    const lines = checkedCheckoutLines(restored);
    assert.ok(lines);
    assert.deepEqual(restored, rows);
    const service = makeMockService(true);
    await service.createOrder({
      cartItems: lines,
      customer: {name:"테스트", phone:"01000000000", address:"테스트 주소", shipping_preference:"auto"},
      paymentMethod:"계좌이체"
    });
    const [header, details] = service.writes.map(write => write.payload);
    assert.equal(header.total_amount, gross);
    assert.deepEqual(readShippingMemo(header.memo).groups.map(g => g.feeStatus), fees);
    assert.deepEqual(details.map(row => row.quantity), rows.map(row => Number(row.quantity)));
    assert.ok(details.every(row => row.unit_price === 27500));
  });
}

test("cart addition and guest merge use numeric quantities, not string concatenation", () => {
  assert.equal(addCartQuantities("30.0", "20"), 50);
  assert.equal(addCartQuantities(" 49 ", 1), 50);
  assert.equal(addCartQuantities(49, "1.00"), 50);
  const invalid = ["49.5", 1.5, "50.00000000000000001", "50.", "0.0", "1e2", false, "100001.0"];
  for (const qty of invalid) {
    for (const count of [qty, addCartQuantities(qty, 1), addCartQuantities(1, qty)]) {
      assert.equal(checkedCheckoutLines([tile("KCC", count)]), null);
    }
  }
  assert.equal(checkedCheckoutLines([tile("KCC", addCartQuantities("100000.0", 1))]), null);
});
