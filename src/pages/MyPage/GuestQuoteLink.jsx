import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { attachMyQuote } from "../../services/confirmedQuote";
import "./GuestQuoteLink.css";

const key = "dk:guest-quote:pending";
function pending() {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) || "null");
    if (v?.receipt && v.id && v.until > Date.now()) return v;
    sessionStorage.removeItem(key);
  } catch { /* optional storage */ }
  return null;
}

export default function GuestQuoteLink({ receipt }) {
  const {user,openLoginModal} = useAuth();
  const [stored] = useState(pending);
  const entry = receipt || stored;
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [hidden,setHidden] = useState(false);
  const navigate = useNavigate();
  const signed = user?.isLoggedIn && user?.id && !user.legacyCustomer && !user.inquiryOperator && !["admin","staff"].includes(user.role);
  if (!entry?.receipt || hidden) return null;
  function discard() {
    try { if (pending()?.id === entry.id) sessionStorage.removeItem(key); } catch { /* optional */ }
    setHidden(true);
  }
  async function link() {
    if (busy) return;
    if (!signed) {
      try {
        sessionStorage.setItem(key, JSON.stringify({id:entry.id,receipt:entry.receipt,until:Date.now()+86400000}));
      } catch { setNotice("로그인 후에도 이 페이지를 열어 두세요."); }
      openLoginModal();
      return;
    }
    setBusy(true); setNotice("");
    try {
      await attachMyQuote(entry.id,entry.receipt,user.id);
      discard();
      navigate("/mypage/estimates?quote="+encodeURIComponent(entry.id),{replace:true});
    } catch (error) { setNotice(error.message); } finally { setBusy(false); }
  }
  return <section className="dk-guest-link">
    <strong>비회원 견적을 내 계정에 연결</strong>
    <p>{signed ? "접수한 견적을 현재 고객 계정에서 확인하고 주문할 수 있어요." : "이 탭에서 이메일 또는 카카오 계정으로 로그인한 뒤 접수 시점부터 24시간 안에 연결해 주세요. 연결하지 않아도 문의는 접수됩니다."}</p>
    {signed && <p>EST-{entry.id.slice(0,8).toUpperCase()} · {user.name || user.username || "로그인한 계정"}</p>}
    <button type="button" disabled={busy} onClick={link}>{busy ? "연결 중…" : signed ? "이 계정에 견적 연결" : "로그인하고 견적 연결"}</button>
    {!receipt && <button type="button" onClick={discard} disabled={busy}>연결 안 함</button>}
    {notice && <p role="alert">{notice}</p>}
  </section>;
}
