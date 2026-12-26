import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter,Route,Routes,useLocation,useSearchParams } from "react-router-dom";
import EstimateRequest from "../../src/pages/Estimate/EstimateRequest.jsx";
import MyQuotes from "../../src/pages/MyPage/MyQuotes.jsx";
import ConfirmedQuoteCheckout from "../../src/pages/Cart/ConfirmedQuoteCheckout.jsx";
import OrderComplete from "../../src/pages/Cart/OrderComplete.jsx";
import { useAuth } from "./mockApi.jsx";

function Detail() {
  const [params]=useSearchParams();
  const {user}=useAuth();
  return <div className="qa-detail"><MyQuotes user={user} inquiryId={params.get("quote")}/></div>;
}
function Payment() {
  const {state}=useLocation();
  return state?.purchaseMode==="confirmedQuote" ? <ConfirmedQuoteCheckout/> : <p>잘못된 결제 경로</p>;
}
const thumbnail="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=";
const entry={pathname:"/estimate/request",state:{workType:"자재만 구매",quoteItems:[
  {id:"qa-1",name:"센스타일 트랜디",code:"TS5548P",brand:"KCC",category:"데코타일",spec:"457.2 × 457.2mm",unit:"BOX",quantity:1001,price:12345,thumbnail},
  {id:"qa-2",name:"마감 자재",code:"ZJ-42",brand:"LX",category:"장판",spec:"2.2T",unit:"m",quantity:2.25,thumbnail}
]}};
createRoot(document.getElementById("root")).render(
  <MemoryRouter initialEntries={[entry]}>
    <Routes>
      <Route path="/estimate/request" element={<EstimateRequest/>}/>
      <Route path="/mypage/estimates" element={<Detail/>}/>
      <Route path="/checkout" element={<Payment/>}/>
      <Route path="/order-complete" element={<OrderComplete/>}/>
      <Route path="/orders" element={<p data-testid="orders">주문내역</p>}/>
    </Routes>
  </MemoryRouter>
);
