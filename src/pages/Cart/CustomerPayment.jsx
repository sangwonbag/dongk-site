import React, { useState } from "react";
import { OFFICE_ADDRESS, OFFICE_PHONE } from "../../constants/contact";
import { billingView, won } from "../../services/customerBilling.mjs";
import "./CustomerPayment.css";

const account = "301-0298-9197-81";

export default function CustomerPayment({ order, onRefresh }) {
  const bill = billingView(order);
  const [feedback, setFeedback] = useState("");
  async function copy(value, label) {
    if (!bill.transfer) return;
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(label + " 복사 완료");
    } catch {
      setFeedback("복사할 수 없어요. 숫자를 길게 눌러 복사해 주세요.");
    }
  }
  return <section className="dk-customer-payment" aria-label="결제 내역">
    <div className="dk-payment-head">
      <h3>{bill.label}</h3>
      <button type="button" onClick={onRefresh}>상태 새로고침</button>
    </div>
    {bill.closed ? <p>이 주문은 입금할 필요가 없습니다.</p> : <>
      {bill.verified && <dl>
        {(bill.extra > 0 || bill.discount > 0) && <div><dt>최초 주문금액</dt><dd>{won(order.total_amount)}</dd></div>}
        {bill.extra > 0 && <div><dt>추가금</dt><dd>+{won(bill.extra)}</dd></div>}
        {bill.discount > 0 && <div><dt>할인</dt><dd>−{won(bill.discount)}</dd></div>}
        <div><dt>최종 청구금액 (부가세 포함)</dt><dd>{won(bill.total)}</dd></div>
        <div><dt>입금 확인 금액</dt><dd>{won(bill.paid)}</dd></div>
        {(bill.open || bill.settled) && <div className="dk-pay-balance">
          <dt>남은 결제금액</dt><dd>{won(bill.due)}</dd>
        </div>}
      </dl>}
      {bill.transfer ? <>
        <div className="dk-transfer-action">
          <div><small>NH농협은행 · (주)동경바닥재</small><strong>{account}</strong></div>
          <div className="dk-transfer-buttons">
            <button type="button" onClick={() => copy(account.replaceAll("-", ""), "계좌번호")}>계좌번호 복사</button>
            <button type="button" onClick={() => copy(String(bill.due), "남은 금액")}>금액 복사</button>
          </div>
        </div>
        <div role="status">{feedback}</div>
        <p>이미 입금하셨다면 다시 보내지 마세요. 담당자 확인 후 입금 내역이 반영됩니다.</p>
      </> : bill.visit ? <p>매장 방문결제 · {OFFICE_ADDRESS}<br/>평일 07:00~18:00 / 토요일 07:00~12:00<br/>일요일·공휴일 휴무<br/>방문 전 상품 준비 여부를 확인해 주세요.</p>
        : bill.settled ? <p>추가 입금이 필요하지 않습니다.</p>
        : <p>입금 전 담당자에게 결제 내역을 확인해 주세요. <a href={"tel:" + OFFICE_PHONE}>{OFFICE_PHONE}</a></p>}
    </>}
  </section>;
}
