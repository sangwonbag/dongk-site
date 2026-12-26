// All identities, quotes and transitions are local, and this fixture makes no calls to the store.
const user = { id: "qa-sample-customer", name: "테스트 고객", role: "user", isLoggedIn: true };
const params = new URLSearchParams(window.location.search);
const requestedUser = params.get("user");
export const useAuth = () => ({
  user: requestedUser === "guest" ? null : requestedUser === "operator" ? { ...user, inquiryOperator: true } : user,
  loading: false, openLoginModal: () => {}, logout: () => {}
});
export const OFFICE_PHONE = "02-000-0000";
export const getCustomerEstimates = async () => { throw new Error("No legacy table"); };
const selected = [
  { name: "센스타일 트랜디", brand: "KCC", code: "TS5548P", unit: "BOX", quantity: 1001, spec: "457.2 × 457.2mm" },
  { name: "현장별 별도 요청에 따라 확인이 필요한 매우 긴 품명의 마감 자재", brand: "QA", code: "SAMPLE-MATERIAL-CODE-VERY-LONG-0123456789", quantity: 2.25, unit: "m" }
];
const request = { created_at: "2026-12-25T01:23:00Z", work_type: "자재만 구매", address: "경기 하남시", selected_items: selected };
const published = {
  revision: 4, quote: { items: selected.map((item,i)=>({...item, unitPrice:i?4000:27000})),
    labor:0, demolition:0, accessories:0, shipping:5000, other:0, discount:1000,
    vatIncluded:false, validUntil:"2099-12-31", notes:"수령 방법을 주문서에서 선택해 주세요." },
  totals:{ materials:27036000, extras:5000, discount:1000, subtotal:27040000, vat:2704000, total:29744000 }
};
const rows = [
  { ...request, ...published, inquiry_id:"payable", stage:"quoted", checkout_available:true },
  { ...request, inquiry_id:"pending", stage:"pending", checkout_available:false, quote:null, totals:null },
  { ...request, ...published, inquiry_id:"expired", stage:"expired", checkout_available:false, quote:{...published.quote, validUntil:"2025-01-31"} },
  { ...request, ...published, inquiry_id:"converted", stage:"converted", checkout_available:false, order_id:"sample-order", order_no:"QA-ORDER-0001" },
  { ...request, ...published, inquiry_id:"offline", stage:"converted", checkout_available:false, order_id:null, order_no:null },
  { ...request, inquiry_id:"done", stage:"pending", status:"done", checkout_available:false, checkout_reason:"담당자에게 진행 상태를 확인해 주세요." },
  { ...request, inquiry_id:"failed", stage:"pending", status:"failed", checkout_available:false, checkout_reason:"담당자에게 진행 상태를 확인해 주세요." },
  { ...request, ...published, inquiry_id:"consult", stage:"quoted", checkout_available:false, checkout_reason:"현장 일정 확인이 필요합니다." }
];
export const getMyQuotes = async () => rows;
export const getMyQuote = async id => id === "foreign" ? rows[0] : rows.find(row=>row.inquiry_id===id) || null;
export default function NoNetworkComponent({children}) { return children || null; }
