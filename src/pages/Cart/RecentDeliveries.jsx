import React, { useRef, useState } from "react";
import { getMyOrders } from "../../services/orderService";
import { OFFICE_ADDRESS } from "../../constants/contact";
import { recentDeliveries } from "../../utils/checkoutDelivery.mjs";

// Remounted per customer. Read a customer's addresses only at their request.
// Do not write recipients or sites into shared device storage.
export default function RecentDeliveries({ onChoose }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const trigger = useRef(null);

  async function load() {
    setError(false);
    setOpen(true);
    if (items) return;
    try {
      setItems(recentDeliveries(await getMyOrders(), OFFICE_ADDRESS));
    } catch {
      setError(true);
    }
  }

  function select(item) {
    setOpen(false);
    onChoose(item);
    trigger.current?.focus();
  }

  return <>
    <button ref={trigger} type="button" className="checkout-text-action dk-recent-trigger"
      aria-expanded={open} aria-controls="dk-recent-list"
      onClick={() => open ? setOpen(false) : load()}>
      {open ? "목록 닫기" : "최근 배송지"}
    </button>
    <div hidden={!open} id="dk-recent-list">
      {error ? <p role="status">배송지를 불러오지 못했어요. 직접 입력하거나 <button type="button" onClick={load} className="checkout-text-action">다시 시도</button>해 주세요.</p>
        : !items ? <p role="status">최근 배송지를 확인하고 있어요.</p>
        : items.length === 0 ? <p role="status">최근 배송지가 없어요. 아래에 받을 주소를 입력해 주세요.</p>
        : <><p>받는 분과 주소를 함께 불러옵니다. 이번 현장과 맞는지 확인해 주세요.</p>
          {items.map((item, index) => <button type="button" className="dk-recent-site" key={index} onClick={() => select(item)}>
            <strong>{item.address} {item.address_detail}</strong>
            <span>{item.name} · 끝번호 {item.phone.replace(/\D/g, "").slice(-4)}</span>
          </button>)}</>}
    </div>
  </>;
}
