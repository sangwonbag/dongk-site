import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Minus, Plus, RefreshCw, X } from "lucide-react";
import { resolveReorder } from "../../services/reorderService";
import { validReorderQuantity, validQuoteQuantity, combineReorderItems } from "../../utils/reorder.mjs";
import { vatIncluded } from "../../utils/vatIncluded.js";
import "./ReorderPanel.css";

export default function ReorderPanel({ order, ownerId, onClose }) {
  const navigate = useNavigate();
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
      if (!controller.signal.aborted) setRows(result.map(row => ({ ...row, quantity: String(row.old.quantity ?? ""), selected: true })));
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message || "현재 자재 정보를 확인하지 못했습니다.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ownerId, order, retry]);
  useEffect(() => { anchor.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, []);
  const update = (index, patch) => setRows(old => old.map((row, i) => i === index ? { ...row, ...patch } : row));
  const selected = rows.filter(row => row.selected);
  const checkoutItems = combineReorderItems(selected);
  const ready = Boolean(checkoutItems);
  const quoteReady = selected.length > 0 && selected.every(row => validQuoteQuantity(row.quantity));
  const subtotal = selected.reduce((sum, row) => sum + (row.item && validReorderQuantity(row.quantity) ? vatIncluded(row.item.price) * Number(row.quantity) : 0), 0);
  const checkout = () => {
    if (!ready) return;
    navigate("/checkout", { state: {
      purchaseMode: "reorder", reorderOwnerId: ownerId,
      reorderItems: checkoutItems
    } });
  };
  const quote = () => {
    if (!quoteReady) return;
    navigate("/estimate/request", { state: { workType: "자재만 구매", quoteItems: selected.map((row, i) => ({
      id: `reorder-${order.id}-${row.old.id ?? i}`, product_id: row.item?.product_id ?? row.old.product_id ?? undefined,
      name: row.old.product_name, code: row.old.product_code, brand: row.old.brand, category: row.old.category,
      spec: row.old.spec, unit: row.old.unit, quantity: Number(row.quantity), thumbnail: row.item?.thumbnail || row.old.image_url
    })) } });
  };
  return <section className="reorder-panel" ref={anchor} aria-label="다시 주문">
    <div className="reorder-heading"><div><h3>다시 주문할 자재</h3><p>필요한 자재와 수량만 선택하세요.</p></div><button type="button" onClick={onClose} className="reorder-icon" aria-label="재주문 닫기"><X size={20}/></button></div>
    {loading ? <p role="status" className="reorder-status">현재 가격과 판매 상태 확인 중…</p> : error ? <div className="reorder-status" role="alert">{error}<button type="button" onClick={() => setRetry(i => i+1)}><RefreshCw size={15}/> 다시 확인</button></div> : <>
      <label className="reorder-all"><input type="checkbox" checked={rows.every(row => row.selected)} onChange={e => setRows(old => old.map(row => ({ ...row, selected: e.target.checked })))} /> 전체 선택 <span>{selected.length}/{rows.length}</span></label>
      <div className="reorder-list">{rows.map((row, i) => <div className="reorder-row" key={row.old.id ?? i}>
        <input type="checkbox" aria-label={`${row.old.product_name} 선택`} checked={row.selected} onChange={e => update(i, {selected:e.target.checked})}/>
        <div className="reorder-image">{(row.item?.thumbnail || row.old.image_url) && <img src={row.item?.thumbnail || row.old.image_url} alt="" loading="lazy" onError={e => {e.currentTarget.style.visibility="hidden";}}/>}</div>
        <div className="reorder-product"><span>{row.old.brand} · {row.old.category}</span><strong>{row.old.product_code || row.old.product_name}</strong><small>{row.old.product_name}{row.old.spec ? ` · ${row.old.spec}` : ""}</small>{row.item ? <b>{vatIncluded(row.item.price).toLocaleString()}원/{row.item.unit === "BOX" ? "박스" : row.item.unit}</b> : <em>{row.reason}</em>}</div>
        <div className="reorder-qty">
          <div><button type="button" aria-label={`${row.old.product_name} 수량 줄이기`} disabled={!row.selected || Number(row.quantity) <= 1} onClick={() => update(i,{quantity:String(Math.max(1, Number(row.quantity)-1))})}><Minus size={15}/></button><input type="number" inputMode="decimal" min="0.01" max="1000000" step="any" aria-label={`${row.old.product_name} 수량`} value={row.quantity} disabled={!row.selected} onChange={e => update(i,{quantity:e.target.value})}/><button type="button" aria-label={`${row.old.product_name} 수량 늘리기`} disabled={!row.selected || Number(row.quantity) >= 1000000} onClick={() => update(i,{quantity:String((Number(row.quantity)||0)+1)})}><Plus size={15}/></button></div>
          <small>{row.old.unit === "BOX" ? "박스" : row.old.unit || "수량"} · 이전 {row.old.quantity}</small>
          {row.selected && !validReorderQuantity(row.quantity) && <small className="reorder-warning">정수 수량은 주문, 소수 수량은 견적문의</small>}
        </div>
      </div>)}</div>
      <div className="reorder-summary"><div><span>선택 {selected.length}종 · 부가세 포함</span><strong>{subtotal.toLocaleString()}원</strong><small>{selected.some(row => !row.item) ? "견적 필요 품목 금액 제외 · 배송비 별도 확인" : "배송비는 주문서에서 확인"}</small></div>
        <div className="reorder-actions"><button type="button" className="reorder-quote" disabled={!quoteReady} onClick={quote}>선택 자재 견적문의</button><button type="button" className="reorder-next" disabled={!ready} onClick={checkout}>주문·결제 <ArrowRight size={17}/></button></div>
      </div>
      {selected.some(row => !row.item) && <p className="reorder-tip">확인이 필요한 자재는 견적문의하거나 선택을 해제하면 나머지 자재를 주문할 수 있어요.</p>}
      {selected.some(row => !validQuoteQuantity(row.quantity)) && <p className="reorder-tip">견적 수량은 1품목당 최대 1,000입니다. 더 많은 수량은 견적 요청사항에서 확인해 주세요.</p>}
    </>}
  </section>;
}
