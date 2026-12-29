import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Landmark, Store } from "lucide-react";
import MainLayout from "../../components/layout/MainLayout";
import ConsultationLinks from "../../components/ui/ConsultationLinks";
import SEO from "../../components/seo/SEO";
import { useAuth } from "../../contexts/AuthContext";
import { getMyQuote, checkoutConfirmedQuote } from "../../services/confirmedQuote";
import { mapOrderToKo } from "../../services/orderService";
import { sendOrderNotification } from "../../services/notificationService";
import { mayOrder, readBusinessOrderStatus } from "../../components/checkout/businessVerification";
import BusinessOrderVerification from "../../components/checkout/BusinessOrderVerification";
import { OFFICE_PHONE } from "../../constants/contact";
import "./ConfirmedQuoteCheckout.css";

const won = value => Number(value).toLocaleString("ko-KR")+"원";
const fees = [["labor","시공비"],["demolition","철거비"],["accessories","부자재비"],["shipping","운반비"],["other","기타 비용"]];

export default function ConfirmedQuoteCheckout() {
  const { state } = useLocation();
  const { user, loading, openLoginModal } = useAuth();
  const allowed = !!user?.id && user.isLoggedIn && !user.inquiryOperator && user.id === state?.quoteOwnerId;
  return <MainLayout hideFloatingContact>
    <SEO title="확정 견적 결제 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/checkout" />
    <main className="cq-checkout">
      {loading ? <p role="status">로그인 상태를 확인하고 있어요.</p> : !allowed ?
        <div className="cq-box"><h1>견적을 받은 계정으로 로그인해 주세요</h1>
          <button className="cq-submit" onClick={openLoginModal} type="button">고객 계정 로그인</button>
          <Link to="/mypage/estimates">내 견적 보기</Link>
        </div> : <QuotePayment key={user.id} user={user} state={state} onSignIn={openLoginModal}/>}
      {!loading && <ConsultationLinks />}
    </main>
  </MainLayout>;
}

function QuotePayment({user, state, onSignIn}) {
  const navigate = useNavigate();
  const [info,setInfo] = useState(null);
  const [loadError,setLoadError] = useState("");
  const [warning,setWarning] = useState("");
  const [blocked,setBlocked] = useState(false);
  const [busy,setBusy] = useState(false);
  const [check,setCheck] = useState({loading:true});
  const inFlight = useRef(false);
  const alert = useRef(null);
  const [form,setForm] = useState({name:"",phone:"",detail:"",payment:"bank_transfer",payer:"",invoice:false,agreeOrder:false,agreeDelivery:false});
  const patch = fields => setForm(old => ({...old,...fields}));
  const detailPath = "/mypage/estimates?quote="+encodeURIComponent(state.inquiryId || "");
  useEffect(() => {
    let active = true;
    getMyQuote(state.inquiryId,user.id).then(record => {
      if (!active) return;
      if (!record || !record.checkout_available || !["quoted","approved"].includes(record.stage) || !record.quote || !(record.totals?.total>0)) {
        setLoadError(record?.checkout_reason || "결제할 수 없는 견적입니다. 내 견적을 확인해 주세요."); return;
      }
      if (record.revision !== state.quoteRevision) {
        setLoadError("견적이 수정됐어요. 새 금액을 확인한 뒤 결제해 주세요."); return;
      }
      setForm(old=>({...old,name:record.customer_name || user.name || "",phone:record.phone || user.phone || ""}));
      setInfo(record);
    }).catch(e=>{if(active)setLoadError(e.message || "견적을 불러오지 못했습니다.");});
    return ()=>{active=false;};
  }, [state.inquiryId,state.quoteRevision,user.id]);
  async function refresh() {
    setCheck({loading:true});
    try { setCheck({gate:await readBusinessOrderStatus()}); }
    catch { setCheck({failed:true}); }
  }
  useEffect(()=>{ void refresh(); },[user.id]);
  useEffect(()=>{ if(warning)alert.current?.focus(); },[warning]);

  async function submit(event) {
    event.preventDefault();
    if (busy || blocked || inFlight.current || !mayOrder(check.gate) || !info) return;
    if (!form.name.trim() || !/^[0-9 +()-]{10,30}$/.test(form.phone.trim()) || !/^\d{10,15}$/.test(form.phone.replace(/\D/g,""))) {
      setWarning("받는 분의 이름과 연락처를 확인해 주세요.");return;
    }
    if (!form.agreeOrder || !form.agreeDelivery) {setWarning("필수 항목 두 가지에 동의해 주세요.");return;}
    inFlight.current=true;setBusy(true);setWarning("");
    try {
      const saved = await checkoutConfirmedQuote(info,user.id,form);
      const order = mapOrderToKo(saved);
      try { sessionStorage.setItem("last_completed_order", JSON.stringify({ id:order.id, user_id:user.id, confirmed_quote:true })); } catch { /* receipt remains in router state */ }
      if (!saved.repeat_request && user.email) {
        try { void Promise.resolve(sendOrderNotification({...order,email:user.email},"customer")).catch(()=>{}); } catch { /* order already recorded */ }
      }
      navigate("/order-complete",{replace:true,state:{order:{ id:order.id, user_id:user.id, confirmed_quote:true }}});
    } catch (error) {
      setWarning(error.message || "접수 결과를 내 견적에서 확인해 주세요.");
      setBlocked(true);setBusy(false);inFlight.current=false;
    }
  }
  if(loadError) return <section className="cq-box"><h1>견적 확인이 필요해요</h1><p role="alert">{loadError}</p><Link className="cq-link" to={detailPath}>내 견적 다시 확인</Link></section>;
  if(!info) return <p role="status">확정 견적을 불러오는 중…</p>;
  const {quote:q,totals:t} = info;
  return <>
    <Link to={detailPath} className="cq-back"><ArrowLeft size={17}/>견적 상세</Link>
    <h1>확정 견적 주문</h1>
    <form className="cq-grid" onSubmit={submit} noValidate>
      <div className="cq-stack">
        <section className="cq-box">
          <h2>{info.work_type || "견적 내용"}</h2>
          {q.validUntil && <p>유효기한 {q.validUntil}까지</p>}
          <ul>{q.items.map((item,i)=><li key={i}>
            <span><strong>{[item.brand,item.name].filter(Boolean).join(" ")}</strong>
              <small>{[item.code,item.spec].filter(Boolean).join(" · ")}</small></span>
            <b>{Number(item.quantity).toLocaleString("ko-KR")}{item.unit==="BOX"?"박스":item.unit}</b>
          </li>)}</ul>
          {q.notes && <p className="cq-note">{q.notes}</p>}
        </section>
        <section className="cq-box">
          <h2>받는 분과 현장 정보</h2>
          <div className="cq-contact"><label>이름 / 업체명<input value={form.name} onChange={e=>patch({name:e.target.value})} maxLength={100} autoComplete="name" required/></label>
            <label>연락처<input type="tel" autoComplete="tel" value={form.phone} onChange={e=>patch({phone:e.target.value})} maxLength={30} required/></label></div>
          <div className="cq-place"><span>견적 기준 주소</span><strong>{info.address}</strong></div>
          <label>상세 주소 보완 (선택)<input value={form.detail} placeholder="번지, 동·호수 등" maxLength={300} onChange={e=>patch({detail:e.target.value})}/></label>
          <p>현장이나 배송 조건이 바뀌면 <a href={"tel:"+OFFICE_PHONE}>담당자에게 변경 요청</a> 후 새 견적을 확인해 주세요.</p>
        </section>
        <section className="cq-box">
          <h2>결제 방법</h2>
          <div className="cq-methods">{[["bank_transfer","계좌이체",Landmark],["store_payment","방문결제",Store]].map(([id,title,Icon])=>
            <label key={id} className={form.payment===id?"cq-selected":""}><input type="radio" name="payment" value={id} checked={form.payment===id} onChange={()=>patch({payment:id})}/><Icon size={18}/>{title}</label>)}</div>
          {form.payment==="bank_transfer" ? <>
            <p>주문 접수 후 입금 계좌와 금액을 확인할 수 있어요.</p>
            <label>입금자명 (받는 분과 다를 때)<input maxLength={60} value={form.payer} onChange={e=>patch({payer:e.target.value})}/></label>
            <label className="cq-check"><input type="checkbox" checked={form.invoice} onChange={e=>patch({invoice:e.target.checked})}/>세금계산서 발행 요청</label>
          </> : <p>주문을 접수하고 매장에서 결제해 주세요.</p>}
        </section>
      </div>
      <div className="cq-stack">
        <section className="cq-box cq-review">
          <h2>결제 금액</h2>
          <dl>
            {Number(t.materials)>0 && <div><dt>자재비</dt><dd>{won(t.materials)}</dd></div>}
            {fees.map(([key,label])=>Number(q[key])>0 && <div key={key}><dt>{label}</dt><dd>{won(q[key])}</dd></div>)}
            {Number(t.discount)>0 && <div><dt>할인</dt><dd>−{won(t.discount)}</dd></div>}
            <div><dt>부가세</dt><dd>{q.vatIncluded?"금액에 포함":won(t.vat)}</dd></div>
            <div className="cq-total"><dt>총액 (부가세 포함)</dt><dd>{won(t.total)}</dd></div>
          </dl>
          <p>결제 방법과 세금계산서 신청 여부에 따라 금액이 달라지지 않아요.</p>
          <BusinessOrderVerification userId={user.id} {...check} onRefresh={refresh} onSignIn={onSignIn}/>
          <label className="cq-check"><input type="checkbox" required checked={form.agreeOrder} onChange={e=>patch({agreeOrder:e.target.checked})}/><span>확정 견적과 <a href="/refund-policy" target="_blank" rel="noreferrer">환불·교환 조건</a>에 동의합니다. (필수)</span></label>
          <label className="cq-check"><input type="checkbox" required checked={form.agreeDelivery} onChange={e=>patch({agreeDelivery:e.target.checked})}/><span>배송 위탁 및 <a href="/privacy" target="_blank" rel="noreferrer">개인정보 제공</a>에 동의합니다. (필수)</span></label>
          {warning && <div ref={alert} className="cq-alert" tabIndex={-1} role="alert">{warning}{blocked && <Link className="cq-link" to={detailPath}>내 견적 다시 확인</Link>}</div>}
          <button className="cq-submit" disabled={!mayOrder(check.gate)||busy||blocked} type="submit">{busy?"주문 접수 중…":won(t.total)+" 주문 접수"}</button>
        </section>
      </div>
    </form>
  </>;
}
