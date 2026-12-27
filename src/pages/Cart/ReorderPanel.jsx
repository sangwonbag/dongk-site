import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Minus, Plus, RefreshCw, X } from "lucide-react";
import { resolveReorder } from "../../services/reorderService";
import {
  createReorderDraft, rememberReorderDraft, reorderQuoteItems, restoreReorderRows,
  splitReorderRows
} from "../../utils/reorder.mjs";
import {
  MAX_QUOTE_QUANTITY, QUOTE_QUANTITY_ERROR, stepQuoteQuantity, validQuoteQuantity
} from "../../utils/quickOrder.mjs";
import { getItemUnitPrice } from "../../utils/orderPricing.mjs";
import "./ReorderPanel.css";

export default function ReorderPanel({ order, ownerId, draft, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const anchor = useRef(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    resolveReorder(ownerId, order.order_items, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        // Refresh live availability without losing quantities edited before switching tabs.
        setRows(previous => restoreReorderRows(result,
          previous.length ? createReorderDraft(ownerId, order.id, previous) : draft,
          ownerId, order));
      }
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message || "현재 자재 정보를 확인하지 못했습니다.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ownerId, order, draft, retry]);

  useEffect(() => {
    anchor.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  const update = (index, patch) =>
    setRows(previous => previous.map((row, i) => i === index ? { ...row, ...patch } : row));
  const { selected, invalid, needsQuote, checkoutItems, overLimit } = splitReorderRows(rows);
  const canQuote = selected.length > 0 && !invalid;
  const mixed = Boolean(checkoutItems && needsQuote.length);
  const subtotal = checkoutItems?.reduce((sum, item) => sum + getItemUnitPrice(item, item.quantity) * item.quantity, 0);

  function draftForReturn() {
    const current = createReorderDraft(ownerId, order.id, rows);
    rememberReorderDraft(location.key, current);
    return current;
  }
  function checkout() {
    if (!checkoutItems) return;
    navigate("/checkout", { state: {
      purchaseMode: "reorder", reorderOwnerId: ownerId, reorderItems: checkoutItems,
      reorderDraft: draftForReturn(), remainingQuoteItems: reorderQuoteItems(order.id, needsQuote)
    } });
  }
  function quote(lines) {
    if (!canQuote || !lines.length) return;
    navigate("/estimate/request", { state: {
      workType: "자재만 구매", quoteItems: reorderQuoteItems(order.id, lines), reorderDraft: draftForReturn()
    } });
  }
  return <section className="reorder-panel" ref={anchor} aria-label="다시 주문">
    <div className="reorder-heading">
      <h3>다시 주문할 자재</h3>
      <button type="button" onClick={onClose} className="reorder-icon" aria-label="재주문 닫기"><X size={20}/></button>
    </div>
    {loading ? <p role="status" className="reorder-status">현재 가격과 판매 상태 확인 중…</p> : error ?
      <div className="reorder-status" role="alert">{error}
        <button type="button" onClick={() => setRetry(i => i + 1)}><RefreshCw size={15}/> 다시 확인</button>
      </div> : <>
      <label className="reorder-all">
        <input type="checkbox" checked={rows.length > 0 && rows.every(row => row.selected)}
          ref={input => { if (input) input.indeterminate = selected.length > 0 && selected.length < rows.length; }}
          onChange={e => {
            const checked = e.target.checked;
            setRows(previous => previous.map(row => ({ ...row, selected: checked })));
          }} />
        전체 선택 <span>{selected.length}/{rows.length}</span>
      </label>
      <div className="reorder-list">{rows.map((row, index) => {
        const { old, item, quantity, selected: checked } = row;
        const title = old.product_name || old.product_code || "자재";
        const qtyInvalid = !validQuoteQuantity(quantity);
        const fraction = !qtyInvalid && item && !Number.isInteger(Number(quantity));
        return <div className="reorder-row" key={row.key}>
          <input type="checkbox" aria-label={`${title} 선택`} checked={checked}
            onChange={e => update(index, { selected: e.target.checked })}/>
          <div className="reorder-image">
            {(item?.thumbnail || old.image_url) && <img src={item?.thumbnail || old.image_url}
              alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = "hidden"; }}/>}
          </div>
          <div className="reorder-product">
            <span>{[old.brand, old.category].filter(Boolean).join(" · ")}</span>
            <strong>{old.product_code || title}</strong>
            <small>{[old.product_code && old.product_code !== title ? title : "", old.spec].filter(Boolean).join(" · ")}</small>
            {item ? <b>{getItemUnitPrice(item, item.quantity).toLocaleString("ko-KR")}원/{item.unit === "BOX" ? "박스" : item.unit}</b> :
              <em>{row.reason || "견적 필요"}</em>}
            {fraction && <em>소수 수량은 견적문의로 접수</em>}
            {checked && item && !fraction && overLimit.has(item.id) && <em>같은 자재 합계가 100,000을 넘으면 견적문의로 접수</em>}
          </div>
          <div className="reorder-qty">
            <div>
              <button type="button" aria-label={`${title} 수량 줄이기`}
                disabled={!checked || qtyInvalid || Number(quantity) <= 1}
                onClick={() => update(index, {quantity: String(stepQuoteQuantity(quantity, -1))})}><Minus size={15}/></button>
              <input type="number" inputMode="decimal" min="0.01" max={MAX_QUOTE_QUANTITY} step="any"
                aria-label={`${title} 수량`} aria-invalid={checked && qtyInvalid} value={quantity} disabled={!checked}
                onChange={e => update(index, {quantity: e.target.value})}/>
              <button type="button" aria-label={`${title} 수량 늘리기`}
                disabled={!checked || qtyInvalid || Number(quantity) > MAX_QUOTE_QUANTITY - 1}
                onClick={() => update(index, {quantity: String(stepQuoteQuantity(quantity, 1))})}><Plus size={15}/></button>
            </div>
            <small>{old.unit === "BOX" ? "박스" : old.unit || "수량"} · 이전 {old.quantity}</small>
          </div>
        </div>;
      })}</div>
      {invalid && <p className="reorder-warning" role="alert">{QUOTE_QUANTITY_ERROR}</p>}
      <div className="reorder-summary">
        <div className="reorder-summary-info" aria-live="polite">
          {checkoutItems ? <>
            <span>{mixed ? "주문 가능 " : "선택 "}{checkoutItems.length}종 · 부가세 포함</span>
            <strong>{subtotal.toLocaleString("ko-KR")}원</strong>
            <small>{mixed ? `견적 필요 ${needsQuote.length}종 제외 · 배송비 별도 확인` : "배송비는 주문서에서 확인"}</small>
          </> : <strong className="reorder-notice">
            {invalid ? "수량을 확인해 주세요" : selected.length ? "견적 후 금액 안내" : "자재를 선택해 주세요"}
          </strong>}
        </div>
        <div className="reorder-actions">
          {checkoutItems && <button type="button" className="reorder-next" onClick={checkout}>
            {mixed ? `주문 가능 ${checkoutItems.length}종 결제` : "주문·결제"} <ArrowRight size={17}/>
          </button>}
          {mixed && <button type="button" className="reorder-quote" onClick={() => quote(needsQuote)}>
            견적 필요 {needsQuote.length}종 문의
          </button>}
          <button type="button" className={mixed ? "reorder-quote-all" : checkoutItems ? "reorder-quote" : "reorder-next"}
            disabled={!canQuote} onClick={() => quote(selected)}>{mixed ? "선택 전체 견적문의" : "선택 자재 견적문의"}</button>
        </div>
      </div>
    </>}
  </section>;
}
