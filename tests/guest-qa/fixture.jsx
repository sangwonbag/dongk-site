import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter,useLocation} from "react-router-dom";
import GuestQuoteLink from "../../src/pages/MyPage/GuestQuoteLink.jsx";
import {submitStoreQuote} from "../../src/services/confirmedQuote.js";
import {AuthContext,sample} from "./mock.js";

function App(){
  const [receipt,setReceipt]=useState(null);
  const [user,setUser]=useState(null);
  const [modal,setModal]=useState(false);
  const {pathname}=useLocation();
  const login=()=>{
    window.__qa.current=sample;
    setReceipt(null);
    setUser(sample);
    setModal(false);
  };
  return <AuthContext.Provider value={{user,openLoginModal:()=>setModal(true)}}>
    <main>
      {pathname==="/mypage/estimates" ? <h2>내 견적</h2> : <>
        {!receipt && !user && <button type="button" onClick={async()=>setReceipt(await submitStoreQuote({name:"검수용 비회원"}))}>비회원 접수</button>}
        <GuestQuoteLink key={user?.id||"guest"} receipt={receipt} />
        {modal && <button type="button" onClick={login}>샘플 로그인 완료</button>}
      </>}
    </main>
  </AuthContext.Provider>;
}
createRoot(document.getElementById("root")).render(<BrowserRouter><App/></BrowserRouter>);
