// The browser tests exercise the real checkout service against this offline RPC stub.
export const scenario = new URLSearchParams(window.location.search).get("case") || "bank_transfer";
const sample = { id:"qa-customer", name:"테스트 거래처", phone:"010-0000-0010", email:"buyer@example.test", isLoggedIn:true };
export const getCurrentUser = () => scenario==="foreign-receipt" ? {...sample,id:"not-owner"} : sample;
export const useAuth = () => ({ user:getCurrentUser(), loading:false, openLoginModal:()=>{} });
export const OFFICE_PHONE = "02-000-0000";
export const KAKAO_CHAT_URL = "#";
export const requireCustomerOrderIdentity = async () => getCurrentUser().id;
export const requireVerifiedOrderAdmin = async () => { throw new Error("Customer fixture"); };
export const trafficInsertFields = () => ({});
export const isDecoTile = item => item.category==="데코타일";
export const getProductUnit = item => item.unit;
export const formatFlooringProductName = item => item.product_name;
export const getShippingOrderFields = () => ({});
export default function Frame({children}) { return children || null; }

const items = [
  {name:"센스타일 트랜디",brand:"KCC",code:"TS5548P",spec:"457.2 × 457.2mm",quantity:1001,unit:"BOX",unitPrice:27000},
  {name:"마감 자재",brand:"LX",code:"ZJ-42",spec:"2.2T",quantity:2.25,unit:"m",unitPrice:4000}
];
const base = {
  inquiry_id:"sample",created_at:"2026-12-25T09:00:00Z",stage:"quoted",revision:4,checkout_available:true,
  work_type:"자재만 구매",address:"경기 하남시",customer_name:"수령 테스트",phone:"010-0000-0000",
  quote:{items, labor:0, demolition:0, accessories:0, shipping:5000, other:0, discount:1000,
    vatIncluded:false,validUntil:"2099-12-31",notes:"수령 일정을 확인해 주세요."},
  totals:{materials:27036000,extras:5000,discount:1000,subtotal:27040000,vat:2704000,total:29744000}
};
const pixel = "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=";
const log = {reads:[],charges:[],notices:[]};
function record(key, value) {
  log[key].push(value);
  document.getElementById("qa-log").textContent = JSON.stringify(log);
}
export async function sendOrderNotification(order,recipient) { record("notices",{id:order.id,recipient}); }
let saved = null;
function current() {
  if (saved) return {...base,stage:"converted",order_id:saved.id,order_no:saved.order_no,checkout_available:false};
  if (log.reads.length > 1) {
    if (scenario==="expired") return {...base,stage:"expired",checkout_available:false,checkout_reason:"견적 유효기간이 지났습니다."};
    if (scenario==="revised") return {...base,revision:5,quote:{...base.quote,shipping:15000},totals:{...base.totals,extras:15000,subtotal:27050000,vat:2705000,total:29755000}};
  }
  return base;
}
function order(form) {
  // Match the existing bank_transfer DB constraint. The real mapOrderToKo recovers the in-store choice.
  return {
    id:"test-order",order_no:"QA-123456",confirmed_quote:true,repeat_request:scenario==="repeat",
    user_id:sample.id,created_at:"2026-12-26T02:00:00Z",customer_name:form.name,phone:form.phone,
    address:base.address,address_detail:form.detail,subtotal:base.totals.subtotal,shipping_fee:base.quote.shipping,
    total_amount:base.totals.total,status:"submitted",payment_method:"bank_transfer",payment_status:"unpaid",
    memo:(form.payment==="store_payment" ? "[결제방식: 동경바닥재 매장 방문결제] " : "")+"[견적전환] [고객확정견적 EST-SAMPLE / 4차]",
    order_items:items.map((item,i)=>({
      id:String(i),product_name:item.name,product_code:item.code,brand:item.brand,spec:item.spec,unit:item.unit,
      category:i===0?"데코타일":"장판",quantity:item.quantity,unit_price:item.unitPrice,image_url:pixel
    }))
  };
}
export const supabase = {
  async rpc(name, args) {
    if (name==="dk_business_order_status") return {data:{mode:"upload",status:scenario==="pending" ? "pending" : "approved"}};
    if (name==="dk_my_store_quotes") {
      record("reads",args);
      return {data:args.p_inquiry_id==="sample" && args.p_customer===sample.id ? [current()] : []};
    }
    if (name==="dk_checkout_store_quote") {
      record("charges",args);
      if (scenario==="retry" && log.charges.length===1) return {error:{message:"QUOTE_REVISION_CONFLICT"}};
      if (scenario==="slow") await new Promise(resolve=>setTimeout(resolve,200));
      saved=order(args.p_form);
      if (scenario==="lost-response") return {error:{message:"CONNECTION_INTERRUPTED"}};
      return {data:saved};
    }
    throw new Error("Unexpected RPC "+name);
  }
};
