import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import EstimateRequest from "../../src/pages/Estimate/EstimateRequest.jsx";

const thumbnail = "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=";
const mixed = [
  {id:"reorder-sample-1",name:"센스타일 트랜디",code:"TS5548P",brand:"KCC",category:"데코타일",spec:"457.2 × 457.2mm",unit:"BOX",quantity:1001,price:27000,thumbnail},
  {id:"reorder-sample-2",name:"장판",code:"ZJ-42",brand:"LX",category:"장판",spec:"2.2T",unit:"m",quantity:2.25,thumbnail}
];
const entry = { pathname:"/estimate/request", state:{ workType:"자재만 구매",quoteItems:mixed } };
function Capture(){
  const {pathname,search}=useLocation();
  return <div data-testid="qa-path">{pathname+search}</div>;
}
createRoot(document.getElementById("root")).render(
  <MemoryRouter initialEntries={[entry]}>
    <Routes>
      <Route path="/estimate/request" element={<EstimateRequest/>} />
      <Route path="*" element={<Capture/>} />
    </Routes>
  </MemoryRouter>
);
