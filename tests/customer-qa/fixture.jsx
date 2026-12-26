import React from "react";
import {createRoot} from "react-dom/client";
import {MemoryRouter, Routes, Route, useLocation} from "react-router-dom";
import MyPage from "../../src/pages/MyPage/MyPage.jsx";
function Captured(){
  const { pathname, state } = useLocation();
  return <pre data-testid="route-state">{JSON.stringify({pathname,state})}</pre>;
}
const quote = new URLSearchParams(window.location.search).get("quote");
const initial = quote ? "/mypage/estimates?quote=" + encodeURIComponent(quote) : "/mypage";
createRoot(document.getElementById("root")).render(
  <MemoryRouter initialEntries={[initial]}>
    <Routes>
      <Route path="/mypage" element={<MyPage/>}/>
      <Route path="/mypage/estimates" element={<MyPage/>}/>
      <Route path="*" element={<Captured/>}/>
    </Routes>
  </MemoryRouter>
);
