import React from "react";
import {createRoot} from "react-dom/client";
import {MemoryRouter,Route,Routes,useLocation,useSearchParams} from "react-router-dom";
import MyQuotes from "../../src/pages/MyPage/MyQuotes.jsx";
import ConfirmedQuoteCheckout from "../../src/pages/Cart/ConfirmedQuoteCheckout.jsx";
import OrderComplete from "../../src/pages/Cart/OrderComplete.jsx";
import {useAuth,scenario} from "./mockApi.js";

function Quote() {
  const [params] = useSearchParams();
  const {user} = useAuth();
  return <div className="qa-detail"><MyQuotes user={user} inquiryId={params.get("quote")}/></div>;
}
function Checkout() {
  const {state} = useLocation();
  return state?.purchaseMode==="confirmedQuote" ? <ConfirmedQuoteCheckout/> : <p>잘못된 결제 경로</p>;
}
const start = scenario==="other-user" ? {
  pathname:"/checkout",state:{purchaseMode:"confirmedQuote",inquiryId:"sample",quoteOwnerId:"other",quoteRevision:4}
} : scenario==="foreign-receipt" ? "/order-complete" : "/mypage/estimates?quote=sample";
createRoot(document.getElementById("root")).render(
  <MemoryRouter initialEntries={[start]}>
    <Routes>
      <Route path="/mypage/estimates" element={<Quote/>}/>
      <Route path="/checkout" element={<Checkout/>}/>
      <Route path="/order-complete" element={<OrderComplete/>}/>
      <Route path="/orders" element={<p data-testid="orders">주문내역</p>}/>
    </Routes>
  </MemoryRouter>
);
