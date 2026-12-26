import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { getMyQuote, getMyQuotes } from "../../services/confirmedQuote";
import { OFFICE_PHONE } from "../../constants/contact";
import "./MyQuotes.css";

const stages = {
  pending: "견적 준비 중", quoted: "견적 확정", approved: "진행 요청 완료",
  converted: "주문 접수", cancelled: "취소", expired: "유효기간 만료", consult: "담당자 확인 필요"
};
const charges = [
  ["labor", "시공비"], ["demolition", "철거비"], ["accessories", "부자재비"],
  ["shipping", "운반비"], ["other", "기타 비용"]
];
const format = value => Number(value).toLocaleString("ko-KR", { maximumFractionDigits: 12 });
const money = value => format(value) + "원";
const unit = value => String(value || "").toUpperCase() === "BOX" ? "박스" : value;
function stage(row) {
  if (row.order_id) return "converted";
  if (row.stage === "pending" && ["done", "failed"].includes(row.status)) return "consult";
  return row.stage;
}
const hasQuote = row => ["quoted", "approved", "converted", "expired"].includes(stage(row)) &&
  !!row.quote && Number(row.totals?.total) > 0;
const canCheckout = row => row.checkout_available === true && hasQuote(row) &&
  ["quoted", "approved"].includes(stage(row)) && row.revision != null;
const reference = row => "EST-" + String(row.inquiry_id).slice(0, 8).toUpperCase();
const detailPath = row => "/mypage/estimates?quote=" + encodeURIComponent(row.inquiry_id);
const itemsOf = row => {
  const items = hasQuote(row) ? row.quote.items : row.selected_items;
  return Array.isArray(items) ? items : [];
};
const received = row => {
  if (!row.created_at || !Number.isFinite(Date.parse(row.created_at))) return "";
  return new Date(row.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
};
function itemTitle(item) {
  const brand = String(item.brand || "").trim();
  const name = String(item.name || item.product_name || "").trim();
  const code = String(item.code || item.product_code || "").trim();
  const title = [!name.includes(brand) && brand, name].filter(Boolean).join(" ");
  return [title, !title.includes(code) && code].filter(Boolean).join(" · ") || "자재";
}

function Stage({ row }) {
  return <span className={"mq-stage" + (canCheckout(row) ? " mq-ready" : "")}>
    {stages[stage(row)] || "문의 접수"}
  </span>;
}

function QuoteList({ rows }) {
  if (!rows.length) return <div className="mq-message">
    <p>이 계정으로 접수한 견적문의가 없어요.</p>
    <Link className="mq-primary" to="/estimate/request">견적문의하기</Link>
  </div>;
  return <div className="mq-list">
    {rows.map(row => {
      const items = itemsOf(row);
      return <Link className="mq-card" key={row.inquiry_id} to={detailPath(row)}>
        <span className="mq-line">
          <span className="mq-meta">{[received(row), reference(row)].filter(Boolean).join(" · ")}</span>
          <Stage row={row} />
        </span>
        <strong className="mq-title">
          {items.length ? itemTitle(items[0]) : row.work_type || "견적문의"}
          {items.length > 1 ? ` 외 ${items.length - 1}종` : ""}
        </strong>
        {row.address && <span className="mq-location">{row.address}</span>}
        <span className="mq-line mq-caption">
          <span>{hasQuote(row) ? money(row.totals.total) : (row.work_type || "견적문의")}</span>
          <span>{canCheckout(row) ? "견적 확인" : "상세 보기"}<ChevronRight size={16} aria-hidden="true" /></span>
        </span>
      </Link>;
    })}
  </div>;
}

function QuoteSummary({ row }) {
  const { quote, totals } = row;
  return <dl className="mq-pricing">
    {Number(totals.materials) > 0 && <div><dt>자재비</dt><dd>{money(totals.materials)}</dd></div>}
    {charges.map(([key, title]) => Number(quote[key]) > 0 &&
      <div key={key}><dt>{title}</dt><dd>{money(quote[key])}</dd></div>)}
    {Number(totals.discount) > 0 && <div><dt>할인</dt><dd>−{money(totals.discount)}</dd></div>}
    <div><dt>부가세</dt><dd>{quote.vatIncluded ? "금액에 포함" : money(totals.vat)}</dd></div>
    <div className="mq-total"><dt>견적 합계</dt><dd><strong>{money(totals.total)}</strong></dd></div>
  </dl>;
}

function QuoteDetail({ row, user }) {
  const navigate = useNavigate();
  const items = itemsOf(row);
  const priced = hasQuote(row);
  const payable = canCheckout(row);
  const state = stage(row);
  const isClosed = state === "expired" || state === "cancelled";
  const checkout = () => {
    if (!payable) return;
    // Only the lookup key and expected revision travel. Checkout reloads the server quote.
    navigate("/checkout", { state: {
      purchaseMode: "confirmedQuote", inquiryId: row.inquiry_id,
      quoteRevision: row.revision, quoteOwnerId: user.id
    } });
  };
  const requestAgain = () => navigate("/estimate/request", { state: {
    workType: row.work_type,
    quoteItems: items.map((item, i) => ({
      id: `quote-${row.inquiry_id}-${i}`, name: item.name || item.product_name, code: item.code || item.product_code,
      brand: item.brand, spec: item.spec, quantity: item.quantity, unit: item.unit
    })),
    requestMemo: reference(row) + " 재견적 요청"
  } });

  return <article className="mq-detail">
    <div className="mq-line">
      <span className="mq-meta">{[received(row), reference(row)].filter(Boolean).join(" · ")}</span>
      <Stage row={row} />
    </div>
    <h1>{row.work_type || "견적문의"}</h1>
    {row.address && <p className="mq-location">{row.address}</p>}
    {priced && row.quote.validUntil && <p className="mq-valid">견적 유효기한 {row.quote.validUntil}</p>}
    {items.length > 0 && <section className="mq-items">
      <h2>{priced ? "견적 자재" : "문의 자재"} · {items.length}종</h2>
      <ul>{items.map((item, i) => <li key={i}>
        <span><strong>{itemTitle(item)}</strong>{item.spec && <small>{item.spec}</small>}</span>
        <span className="mq-qty">{item.quantity > 0 ? format(item.quantity) + (unit(item.unit) || "") : "수량 상담"}
          {priced && Number(item.unitPrice) > 0 && <small>단가 {money(item.unitPrice)}</small>}
        </span>
      </li>)}</ul>
    </section>}
    {priced && <QuoteSummary row={row} />}
    {priced && row.quote.notes && <p className="mq-notes">{row.quote.notes}</p>}
    {state === "converted" && row.order_id ? <>
      {row.order_no && <p className="mq-notes">주문번호 {row.order_no}</p>}
      <Link to="/orders" className="mq-primary mq-orders">주문내역 보기</Link>
    </> : payable ? (
      <button type="button" className="mq-primary mq-pay" onClick={checkout}>
        확인하고 결제하기 <ArrowRight size={18} aria-hidden="true" />
      </button>
    ) : isClosed ? (
      <button type="button" className="mq-primary" onClick={requestAgain}>다시 견적문의하기</button>
    ) : state === "pending" ? (
      <p className="mq-notes">담당자가 견적을 확정하면 이곳에서 금액을 확인할 수 있어요.</p>
    ) : <>
      <p className="mq-notes">{state === "converted"
        ? "담당자가 주문을 접수했습니다. 주문 내용은 전화로 확인해 주세요."
        : row.checkout_reason || "진행 방법은 담당자에게 문의해 주세요."}</p>
      <a className="mq-primary" href={"tel:" + OFFICE_PHONE}>전화 문의 {OFFICE_PHONE}</a>
    </>}
  </article>;
}

export default function MyQuotes({ user, inquiryId, operator }) {
  const { openLoginModal } = useAuth();
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState({ loading: true });
  const reload = () => setRefresh(n => n + 1);
  useEffect(() => {
    if (operator) return;
    let active = true;
    setResult({ loading: true });
    async function load() {
      try {
        const data = await (inquiryId ? getMyQuote(inquiryId, user.id) : getMyQuotes(user.id));
        if (!active) return;
        if (inquiryId && (!data || data.inquiry_id !== inquiryId)) {
          setResult({ error: "이 계정에서 확인할 수 없는 견적입니다." });
        } else if (!inquiryId && !Array.isArray(data)) {
          setResult({ error: "견적 목록을 다시 확인해 주세요." });
        } else setResult({ data });
      } catch (error) {
        if (!active) return;
        const login = /로그인|인증|ORDER_CUSTOMER_AUTH_REQUIRED|session|JWT/i.test(error?.message || "");
        setResult({ error: login ? "견적문의에 사용한 이메일 또는 카카오 계정으로 다시 로그인해 주세요." : "견적을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", login });
      }
    }
    load();
    return () => { active = false; };
  }, [inquiryId, operator, refresh, user.id]);

  return <section className="mq-section" aria-label="내 견적문의">
    <div className="mq-tools">
      {inquiryId ? <Link className="mq-back" to="/mypage/estimates"><ChevronLeft size={17} aria-hidden="true" />내 견적문의</Link>
        : <h2>내 견적문의</h2>}
      {!operator && <button type="button" className="mq-refresh" disabled={result.loading} onClick={reload}>
        <RefreshCw size={15} aria-hidden="true" />새로고침
      </button>}
    </div>
    {operator || result.error ? <div className="mq-message" role="alert">
      <p>{operator ? "견적을 확인하려면 문의한 고객 계정으로 로그인해 주세요." : result.error}</p>
      {(operator || result.login) && <button className="mq-primary" type="button" onClick={openLoginModal}>고객 계정 로그인</button>}
    </div> : result.loading ? <p className="mq-message" role="status">견적 확인 중…</p>
      : inquiryId ? <QuoteDetail row={result.data} user={user} />
      : <QuoteList rows={result.data} />}
  </section>;
}
