import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import MainLayout from "../../components/layout/MainLayout";
import { KAKAO_CHAT_URL } from "../../constants/contact";
import { CheckCircle2 } from "lucide-react";
import { isDecoTile } from "../../utils/decotileUtils";
import SEO from "../../components/seo/SEO";
import { getStoredShippingSummary, readShippingMemo } from "../../utils/shippingSnapshot.js";
import { paymentState } from "../../utils/quickOrder.mjs";
import "./OrderComplete.css";


export default function OrderComplete() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [order, setOrder] = useState(null);
  const [isItemsExpanded, setIsItemsExpanded] = useState(true);
  const [copyFeedback, setCopyFeedback] = useState("");
  async function copyPayment(value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyFeedback(label + " 복사 완료");
    } catch {
      setCopyFeedback("복사할 수 없어요. 화면에서 직접 선택해 복사해 주세요.");
    }
  }

  // Only the logged-in buyer may view a receipt, even on a shared device.
  // Session storage keeps refresh working without leaking receipts across tabs.
  useEffect(() => {
    if (authLoading || !user?.isLoggedIn) { setOrder(null); return; }
    try {
      const candidate = location.state?.order || JSON.parse(sessionStorage.getItem("last_completed_order") || "null");
      const ownerMatches = candidate?.user_id && String(candidate.user_id) === String(user.id);
      const freshReceipt = location.state?.order && !candidate?.user_id;
      setOrder(ownerMatches || freshReceipt ? candidate : null);
    } catch { setOrder(null); }
  }, [location, user?.id, user?.isLoggedIn, authLoading]);

  const handleGoHome = () => navigate("/");
  const handleGoOrders = () => navigate("/orders");
  const handleGoCart = () => navigate("/cart");

  // Parse delivery date, time and memo text if stored in finalMemo format: [희망배송일: YYYY-MM-DD] [희망시간: HH:mm] Memo
  let deliveryDate = "";
  let deliveryTime = "";
  let memoText = "";
  if (order && order.memo) {
    memoText = readShippingMemo(order.memo).cleanMemo;
    if (memoText.includes("[희망배송일:")) {
      const match = memoText.match(/\[희망배송일:\s*([^\]]+)\]/);
      if (match) {
        deliveryDate = match[1];
        memoText = memoText.replace(/\[희망배송일:\s*[^\]]+\]/, "").trim();
      }
    }
    if (memoText.includes("[희망시간:")) {
      const match = memoText.match(/\[희망시간:\s*([^\]]+)\]/);
      if (match) {
        deliveryTime = match[1];
        memoText = memoText.replace(/\[희망시간:\s*[^\]]+\]/, "").trim();
      }
    }
  }

  // Format YYYY-MM-DD and HH:mm to Korean display date
  const formatKoreanDateTime = (dateStr, timeStr) => {
    if (!dateStr) return "";
    let formattedDate = dateStr;
    const dateMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateMatch) {
      const year = parseInt(dateMatch[1]);
      const month = parseInt(dateMatch[2]);
      const day = parseInt(dateMatch[3]);
      formattedDate = `${year}년 ${month}월 ${day}일`;
    }
    if (!timeStr) {
      return `${formattedDate} (시간 미지정)`;
    }
    return `${formattedDate} ${timeStr}`;
  };

  // Fallback / Empty state
  if (authLoading) return <MainLayout hideFloatingContact><div className="order-complete-error-container"><p role="status">주문 정보를 확인하고 있습니다…</p></div></MainLayout>;
  if (!order || !user?.isLoggedIn || (order.user_id && String(order.user_id) !== String(user.id))) {
    return (
      <MainLayout hideFloatingContact>
        <div className="order-complete-error-container">
          <div className="order-complete-error-box">
            <h3 className="error-title">주문 정보를 찾을 수 없습니다.</h3>
            <p className="error-desc">주문내역에서 접수 여부를 확인해 주세요. 확인 전 같은 주문을 다시 접수하지 마세요.</p>
            <div className="error-actions">
              <button className="btn-error-primary" onClick={handleGoOrders}>
                주문내역 확인
              </button>
              <button className="btn-error-outline" onClick={handleGoHome}>
                홈으로 돌아가기
              </button>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  const shippingSummary = getStoredShippingSummary(order);
  const remaining = location.state?.remainingOwnerId === user?.id && Array.isArray(location.state?.remainingQuoteItems) ? location.state.remainingQuoteItems : [];
  const quoted = order.confirmed_quote === true;
  const storePayment = ["동경바닥재 방문결제", "store_payment"].includes(order.payment_method);
  const status = paymentState(order.payment_status, storePayment);
  const amount = Number(order.total_amount);
  const canTransfer = !storePayment && status.pending && Number.isFinite(amount) && amount > 0;

  return (
    <MainLayout hideFloatingContact>
      <SEO title="주문완료 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/order-complete" />
      <div className="order-complete-page-wrapper">
        
        {/* 1. Progress steps stage indicator */}
        <div className="order-complete-progress-bar container">
          <div className="progress-step-item done">
            <span className="step-circle">01</span>
            <span className="step-label">{quoted ? "견적 확인" : "자재 선택"}</span>
          </div>
          <div className="progress-step-line done"></div>
          <div className="progress-step-item done">
            <span className="step-circle">02</span>
            <span className="step-label">배송/결제</span>
          </div>
          <div className="progress-step-line active"></div>
          <div className="progress-step-item active">
            <span className="step-circle">03</span>
            <span className="step-label">주문접수</span>
          </div>
        </div>

        <div className="order-complete-main-content container">
          
          {/* 2. Success message header banner */}
          <div className="order-complete-success-banner">
            <div className="success-check-icon-wrap">
              <CheckCircle2 size={52} className="success-check-icon" />
            </div>
            <h2 className="success-banner-title">주문이 접수되었습니다.</h2>
            <p className="success-banner-desc">담당자가 주문 내용을 확인한 후 신속하게 출고 상담을 위해 연락드리겠습니다.</p>
            
            <div className="success-banner-meta">
              <div className="meta-row">
                <span className="meta-label">주문번호</span>
                <strong className="meta-value order-no">{order.order_no}</strong>
              </div>
              <div className="meta-row">
                <span className="meta-label">주문일시</span>
                <span className="meta-value">
                  {order.created_at ? new Date(order.created_at).toLocaleString("ko-KR") : "-"}
                </span>
              </div>
            </div>
          </div>

          {remaining.length > 0 && <section className="order-complete-card-v3 pay-next-card">
            <h3>주문에 포함되지 않은 자재 {remaining.length}종</h3>
            <p>{remaining.map(item => item.code || item.name).join(" · ")}</p>
            <button type="button" className="pay-next-orders" onClick={() => navigate("/estimate/request", {state:{quoteItems:remaining,workType:"자재만 구매"}})}>남은 {remaining.length}종 견적문의</button>
          </section>}
          <section className="order-complete-card-v3 pay-next-card" aria-label="다음 결제 단계">
            <div className="pay-next-heading"><h3>{status.paid ? "입금 확인 완료" : canTransfer ? "계좌이체 안내" : storePayment && status.pending ? "방문결제 안내" : "결제 상태"}</h3><span className={`payment-status-badge ${status.paid ? "paid" : "unpaid"}`}>{status.label}</span></div>
            {canTransfer ? <>
              <div className="pay-next-amount"><div><small>입금할 금액 (부가세 포함)</small><strong>{amount.toLocaleString("ko-KR")}원</strong></div><button type="button" onClick={() => copyPayment(String(amount), "입금금액")}>금액 복사</button></div>
              <div className="pay-next-account"><div><small>NH농협은행 · (주)동경바닥재</small><strong>301-0298-9197-81</strong></div><button type="button" onClick={() => copyPayment("3010298919781", "계좌번호")}>계좌번호 복사</button></div>
              <p>입금 확인 후 상품을 준비합니다. 이미 입금했다면 재입금하지 말고 주문내역을 확인하세요. {quoted ? "배송 조건은 확정 견적을 확인해 주세요." : "착불 운임은 수령 시 별도로 결제합니다."}</p>
            </> : storePayment && status.pending ? <>
              <strong>경기 하남시 서하남로 37 (동경바닥재)</strong>
              <p>평일 07:00 ~ 18:00 / 주말 07:00 ~ 12:00. 방문 전에 상품 준비 여부를 확인해 주세요.</p>
            </> : <p>{status.paid ? "입금이 확인되었습니다. 주문내역에서 진행 상황을 확인하세요." : "현재 결제 상태를 주문내역 또는 담당자에게 확인해 주세요."}</p>}
            <div role="status" className="pay-next-feedback">{copyFeedback}</div>
            <button type="button" className="pay-next-orders" onClick={handleGoOrders}>주문내역 확인</button>
          </section>
          {/* 3. Items list / Collapsible items card */}
          <div className="order-complete-card-v3 items-collapse-card">
            <div className="card-collapse-header" onClick={() => setIsItemsExpanded(!isItemsExpanded)}>
              <div className="header-left">
                <span className="header-icon">🧱</span>
                <h3 className="card-section-title">주문 자재 내역</h3>
                <span className="items-count-badge">총 {order.order_items?.length || 0}개 상품</span>
              </div>
              <button className="btn-collapse-toggle">
                {isItemsExpanded ? "상세 정보 접기 ▲" : "상세 정보 펼치기 ▼"}
              </button>
            </div>

            {isItemsExpanded && (
              <div className="card-collapse-body">
                <div className="items-table-list">
                  {order.order_items?.map((item, idx) => (
                    <div key={idx} className="item-row-card">
                      <div className="item-img-container">
                        <img 
                          src={item.image_url || "/images/placeholder.png"} 
                          alt={item.product_name} 
                          className="item-row-img" 
                          onError={(e) => { e.target.src = "/images/cross_section.png"; }}
                        />
                      </div>
                      <div className="item-row-details">
                        <span className="item-row-brand">{item.brand}</span>
                        <h4 className="item-row-name">{item.product_name}</h4>
                        {item.spec && <p className="item-row-spec">규격: {item.spec}</p>}
                        <div className="item-row-pricing">
                          <span className="item-row-qty">
                            {quoted ? Number(item.quantity).toLocaleString("ko-KR") + (item.unit === "BOX" ? "박스" : (item.unit || "개")) : isDecoTile(item) 
                              ? `${item.quantity}박스 (${item.quantity}평)` 
                              : `${item.quantity} ${item.unit || "개"}`}
                          </span>
                          <span className="item-row-price-unit">(@ {item.unit_price?.toLocaleString()}원)</span>
                          <strong className="item-row-total">{Math.round(item.unit_price * item.quantity).toLocaleString()}원</strong>
                        </div>
                      </div>
                    </div>

                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 4. 2-Column information split grid */}
          <div className="order-complete-grid-v3">
            
            {/* Left Column: Shipping Details */}
            <div className="order-complete-card-v3 flex-column">
              <h3 className="card-section-title border-bottom">받는 사람 정보</h3>
              
              <div className="card-details-table">
                <div className="details-row">
                  <span className="details-lbl">이름 / 상호</span>
                  <span className="details-val">{order.customer_name}</span>
                </div>
                <div className="details-row">
                  <span className="details-lbl">연락처</span>
                  <span className="details-val">{order.phone}</span>
                </div>
                <div className="details-row">
                  <span className="details-lbl">{shippingSummary.groups.length > 0 && shippingSummary.groups.every(group => group.method === "pickup") ? "수령 장소" : "배송 주소"}</span>
                  <span className="details-val">
                    {order.address} {order.address_detail ? `, ${order.address_detail}` : ""}
                  </span>
                </div>
                {deliveryDate && (
                  <div className="details-row">
                    <span className="details-lbl">희망 배송일시</span>
                    <strong className="details-val text-blue">
                      {formatKoreanDateTime(deliveryDate, deliveryTime)}
                    </strong>
                  </div>
                )}
                <div className="details-row">
                  <span className="details-lbl">{quoted ? "견적 내용" : "배송 요청사항"}</span>
                  <span className="details-val">{quoted ? <button className="checkout-text-action" type="button" onClick={()=>navigate("/mypage/estimates")}>내 견적 보기</button> : memoText || "없음"}</span>
                </div>
              </div>
            </div>

            {/* Right Column: Payment Details */}
            <div className="order-complete-card-v3 flex-column">
              <h3 className="card-section-title border-bottom">결제 정보</h3>

              <div className="card-details-table">
                <div className="details-row">
                  <span className="details-lbl">{quoted ? "할인 반영 견적 소계" : "상품 금액"}</span>
                  <span className="details-val">{(order.subtotal || order.total_amount)?.toLocaleString()}원</span>
                </div>
                <div className="details-row">
                  <span className="details-lbl">배송비 / 추가요금</span>
                  <span className="details-val text-gray">{quoted ? (Number(order.shipping_fee) > 0 ? Number(order.shipping_fee).toLocaleString() + "원 (견적 반영)" : "확정 견적 조건 적용") : shippingSummary.feeLabel}</span>
                </div>
                {!quoted && shippingSummary.groups.map(group => (
                  <div key={group.id} className="details-row">
                    <span className="details-lbl">{group.brandLabel}<br /><small>{group.methodLabel}{group.decotileBoxes > 0 ? ` · 데코타일 ${group.decotileBoxes}평` : ""}</small></span>
                    <span className="details-val">{group.feeLabel}</span>
                  </div>
                ))}
                {!quoted && shippingSummary.groups.length > 1 && shippingSummary.groups.some(group => group.method !== "pickup") && (
                  <p className="text-gray">서로 다른 브랜드는 각각 배송되며, 착불 운임도 배송별로 적용됩니다.</p>
                )}
                {quoted && <div className="details-row">
                  <span className="details-lbl">부가세</span>
                  <span className="details-val">{amount > order.subtotal ? (amount - order.subtotal).toLocaleString() + "원" : "금액에 포함"}</span>
                </div>}
                <div className="details-row total-amount-row">
                  <span className="details-lbl">총 결제금액</span>
                  <strong className="details-val price-highlight">
                    {order.total_amount?.toLocaleString()}원
                  </strong>
                </div>
                <div className="details-row">
                  <span className="details-lbl">결제 수단</span>
                  <span className="details-val">{order.payment_method || "계좌이체"}</span>
                </div>
                <div className="details-row">
                  <span className="details-lbl">결제 상태</span>
                  <span className={`payment-status-badge ${status.paid ? "paid" : "unpaid"}`}>
                    {status.label}
                  </span>
                </div>
              </div>


            </div>

          </div>

          {/* 5. Button Actions Row */}
          <div className="order-complete-actions-v3">
            <button className="btn-action-complete outline" onClick={handleGoOrders}>
              주문내역 확인하기
            </button>
            <a href="tel:02-487-9775" className="btn-action-complete tel-consult">
              📞 전화 상담 (02-487-9775)
            </a>
            <a 
              href={KAKAO_CHAT_URL} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="btn-action-complete kakao-consult"
              style={{
                backgroundColor: '#FEE500',
                color: '#191919',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: '600'
              }}
            >
              💬 카카오톡 1:1 상담
            </a>
            <button className="btn-action-complete primary" onClick={handleGoHome}>
              쇼핑 계속하기
            </button>
          </div>

        </div>

      </div>
    </MainLayout>
  );
}

