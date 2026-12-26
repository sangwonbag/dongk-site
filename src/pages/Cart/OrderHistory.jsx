import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { useAuth } from "../../contexts/AuthContext";
import ReorderPanel from "./ReorderPanel";
import { returnReorderDraft } from "../../utils/reorder.mjs";
import { getMyOrders } from "../../services/orderService";
import { ChevronDown, ChevronUp, Package, Calendar, CreditCard, ClipboardList, RotateCcw } from "lucide-react";
import { LoadingSpinner, ErrorState, EmptyState } from "../../components/ui";
import { formatFlooringProductName } from "../../utils/brandUtils";
import { isDecoTile } from "../../utils/decotileUtils";
import SEO from "../../components/seo/SEO";
import "./OrderHistory.css";


export default function OrderHistory() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading, openLoginModal } = useAuth();
  const ownerId = user?.isLoggedIn ? user.id : null;
  const [orders, setOrders] = useState([]);
  const [loadedFor, setLoadedFor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [expandedOrders, setExpandedOrders] = useState(new Set());
  const [reorderId, setReorderId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setOrders([]);
    setLoadedFor(null);
    setExpandedOrders(new Set());
    setReorderId(null);
    setDraft(null);
    setErrorMsg("");
    setLoading(true);
    if (authLoading || !ownerId) return () => { cancelled = true; };
    getMyOrders().then(data => {
      if (cancelled) return;
      const currentOrders = data || [];
      const restored = returnReorderDraft(location, ownerId, currentOrders);
      setOrders(currentOrders);
      setDraft(restored);
      setReorderId(restored?.orderId ?? null);
    }).catch(err => {
      if (!cancelled) setErrorMsg(err.message || "주문 내역을 불러오는데 실패했습니다.");
    }).finally(() => {
      if (!cancelled) { setLoadedFor(ownerId); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, [authLoading, ownerId, location, retry]);

  // 아코디언 토글 토글러
  const toggleExpand = (orderId) => {
    setExpandedOrders(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  // 날짜 포맷팅
  const formatDate = (isoString) => {
    if (!isoString) return "-";
    const date = new Date(isoString);
    return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  // Parse delivery date, time and memo text if stored in finalMemo format: [희망배송일: YYYY-MM-DD] [희망시간: HH:mm] Memo
  const extractDeliveryDateAndTime = (memo) => {
    if (!memo) return { cleanMemo: "", deliveryDate: "", deliveryTime: "" };
    let deliveryDate = "";
    let deliveryTime = "";
    let cleanMemo = memo;

    const dateMatch = cleanMemo.match(/\[희망배송일:\s*([^\]]+)\]/);
    if (dateMatch) {
      deliveryDate = dateMatch[1];
      cleanMemo = cleanMemo.replace(/\[희망배송일:\s*[^\]]+\]/, "").trim();
    }

    const timeMatch = cleanMemo.match(/\[희망시간:\s*([^\]]+)\]/);
    if (timeMatch) {
      deliveryTime = timeMatch[1];
      cleanMemo = cleanMemo.replace(/\[희망시간:\s*[^\]]+\]/, "").trim();
    }

    return { cleanMemo, deliveryDate, deliveryTime };
  };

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

  // 상품명 요약 생성 (예: "자재A 외 2건")
  const getProductSummary = (order) => {
    if (!order.order_items || order.order_items.length === 0) return "상품 정보 없음";
    const firstItem = order.order_items[0];
    const firstTitle = `[${firstItem.brand || "브랜드"}] ${firstItem.product_name}`;
    if (order.order_items.length === 1) return firstTitle;
    return `${firstTitle} 외 ${order.order_items.length - 1}건`;
  };

  return (
    <MainLayout hideFloatingContact>
      <SEO title="주문내역 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/orders" />
      <div className="orders-page-container">
        <div className="orders-header">
          <h1>주문 내역</h1>
          <p>이전 주문을 확인하고 필요한 자재만 다시 주문하세요.</p>
        </div>

        {!authLoading && !ownerId ? (
          <EmptyState title="로그인이 필요합니다" description="로그인하면 내 주문내역과 재주문을 이용할 수 있습니다." actionLabel="로그인" onAction={openLoginModal} />
        ) : authLoading || loading || loadedFor !== ownerId ? (
          <LoadingSpinner message="주문 내역을 불러오고 있습니다..." />
        ) : errorMsg && /로그인|ORDER_CUSTOMER_AUTH_REQUIRED|서버 인증/.test(errorMsg) ? (
          <EmptyState title="고객 계정으로 로그인해 주세요"
            description="이메일이나 카카오로 로그인하면 내 주문내역을 확인할 수 있습니다."
            actionLabel="고객 계정 로그인" onAction={() => openLoginModal()} />
        ) : errorMsg ? (
          <ErrorState 
            title="주문 내역 로드 실패" 
            message={errorMsg} 
            retryLabel="다시 시도" 
            onRetry={() => setRetry(i => i + 1)} 
          />
        ) : orders.length === 0 ? (
          <EmptyState 
            title="접수된 주문 내역이 없습니다" 
            description="동경바닥재 자재 찾기 센터에서 원하시는 제품을 담아보세요." 
            actionLabel="자재 보러가기"
            onAction={() => navigate("/materials")}
          />
        ) : (
          <div className="orders-list">
            {orders.map((order) => {
              const isExpanded = expandedOrders.has(order.id);
              const { cleanMemo, deliveryDate, deliveryTime } = extractDeliveryDateAndTime(order.memo);
              const displayDeliveryDate = order.delivery_request_date || deliveryDate;
              return (
                <div key={order.id} className="order-card-wrapper">
                  {/* 주문 카드 메인 헤더 */}
                  <div 
                    className={`order-card-header ${isExpanded ? "open" : ""}`}
                    onClick={() => toggleExpand(order.id)}
                  >
                    <div className="order-header-primary">
                      <span className="order-date-text">
                        <Calendar size={14} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
                        {formatDate(order.created_at)}
                      </span>
                      <span className="order-no-text">주문번호: {order.order_no}</span>
                    </div>

                    <div className="order-header-secondary">
                      <div className="order-title-summary">
                        <Package size={16} className="summary-icon" />
                        <strong>{getProductSummary(order)}</strong>
                      </div>
                      
                      <div className="order-meta-info">
                        <span className="order-total-amount">
                          {order.total_amount?.toLocaleString()}원
                        </span>
                        
                        <div className="badges-wrapper">
                          <span className={`order-status-badge status-${order.status}`}>
                            주문: {order.status}
                          </span>
                          <span className={`order-status-badge payment-${order.payment_status}`}>
                            결제: {order.payment_status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="accordion-toggle-arrow">
                      {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </div>
                  </div>

                  {!!order.order_items?.length && (
                    <div className="order-reorder-action"><button type="button" className="order-reorder-button" aria-expanded={reorderId === order.id} onClick={() => setReorderId(current => current === order.id ? null : order.id)}>
                      <RotateCcw size={16}/> {reorderId === order.id ? "재주문 닫기" : "다시 주문"}
                    </button></div>
                  )}
                  {reorderId === order.id && <ReorderPanel key={`${ownerId}-${order.id}`} order={order} ownerId={ownerId} draft={draft} onClose={() => setReorderId(null)} />}

                  {/* 주문 상세 내용 (아코디언) */}
                  {isExpanded && (
                    <div className="order-card-details">
                      {/* 1. 현장 시공 진행 및 수금 정보 (고객용) */}
                      <div className="details-section-info" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
                        <h4 style={{ color: '#0f172a', marginBottom: '10px' }}>🏗️ 현장 시공 진행 현황</h4>
                        <div className="info-grid">
                          <div className="info-row">
                            <span className="label">시공 진행상태</span>
                            <span className="val" style={{ color: '#0284c7', fontWeight: '800' }}>
                              {order.construction_status || '일정 확인 중'}
                            </span>
                          </div>
                          {order.construction_date && (
                            <div className="info-row">
                              <span className="label">시공 예정일시</span>
                              <span className="val text-blue font-bold">
                                {order.construction_date} ({order.construction_time_slot || '시간 사전협의'})
                              </span>
                            </div>
                          )}
                          <div className="info-row">
                            <span className="label">최종 청구금액</span>
                            <span className="val font-bold">
                              {(order.final_billing_amount || order.total_amount || 0).toLocaleString()}원
                            </span>
                          </div>
                          <div className="info-row">
                            <span className="label">입금 완료금액</span>
                            <span className="val" style={{ color: '#16a34a', fontWeight: '700' }}>
                              {(order.total_paid_amount || 0).toLocaleString()}원
                            </span>
                          </div>
                          <div className="info-row">
                            <span className="label">남은 결제금액</span>
                            <span className="val" style={{ color: (order.outstanding_balance || 0) > 0 ? '#dc2626' : '#16a34a', fontWeight: '800' }}>
                              {(order.outstanding_balance || 0) > 0 ? `${(order.outstanding_balance).toLocaleString()}원 (미수금)` : '완납 (0원)'}
                            </span>
                          </div>
                        </div>

                        {(order.construction_status === '시공 완료' || order.construction_status === '고객 확인' || order.construction_status === '종결') && (
                          <div style={{ marginTop: '12px', padding: '10px 14px', backgroundColor: '#dcfce7', border: '1px solid #86efac', borderRadius: '6px', color: '#15803d', fontSize: '13px', fontWeight: '700' }}>
                            ✅ 현장 시공이 정상적으로 완료되었습니다. 이용해 주셔서 감사합니다!
                          </div>
                        )}
                      </div>

                      {/* 2. 수령인 배송정보 */}
                      <div className="details-section-info">
                        <h4>배송 및 주문 정보</h4>
                        <div className="info-grid">
                          <div className="info-row">
                            <span className="label">주문자 / 업체명</span>
                            <span className="val">{order.customer_name} {order.company_name ? `/ ${order.company_name}` : ""}</span>
                          </div>
                          <div className="info-row">
                            <span className="label">연락처</span>
                            <span className="val">{order.phone}</span>
                          </div>
                          <div className="info-row">
                            <span className="label">배송/시공 주소</span>
                            <span className="val">{order.address} {order.address_detail || ""}</span>
                          </div>
                          {displayDeliveryDate && (
                            <div className="info-row">
                              <span className="label">희망 배송일시</span>
                              <span className="val text-blue font-bold">
                                {formatKoreanDateTime(displayDeliveryDate, deliveryTime)}
                              </span>
                            </div>
                          )}
                          <div className="info-row">
                            <span className="label">결제 방식</span>
                            <span className="val">
                              <CreditCard size={13} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                              {order.payment_method}
                            </span>
                          </div>
                          {cleanMemo && (
                            <div className="info-row full-width">
                              <span className="label">요청사항</span>
                              <span className="val memo-val">{cleanMemo}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 2. 상세 품목 목록 */}
                      <div className="details-section-items">
                        <h4>주문 상품 상세</h4>
                        <div className="items-table-header">
                          <span>상품명/상세</span>
                          <span className="text-right">수량</span>
                          <span className="text-right">단가</span>
                          <span className="text-right">금액</span>
                        </div>

                        <div className="items-table-body">
                          {order.order_items?.map((item) => {
                            const hasPrice = item.unit_price > 0;
                            return (
                              <div key={item.id} className="items-table-row">
                                <div className="item-name-cell">
                                  {item.image_url && (
                                    <img 
                                      src={item.image_url} 
                                      alt={item.product_name} 
                                      className="item-thumbnail" 
                                      loading="lazy"
                                      decoding="async"
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = '/images/no-image.svg';
                                      }}
                                    />
                                  )}
                                  <div className="item-txt-info">
                                    <strong className="brand-label">[{item.brand}]</strong>
                                    <span className="product-name">{formatFlooringProductName(item)}</span>
                                    <div className="item-sub-specs">
                                      {item.product_code && <span>코드: {item.product_code}</span>}
                                      {item.spec && <span>규격: {item.spec}</span>}
                                    </div>
                                  </div>
                                </div>
                                <div className="item-qty-cell text-right">
                                  {isDecoTile(item) ? `${item.quantity}박스 (${item.quantity}평)` : `${item.quantity}${item.category === '장판' ? 'm' : (item.unit || "개")}`}
                                </div>

                                <div className="item-price-cell text-right">
                                  {hasPrice ? `${item.unit_price?.toLocaleString()}원${item.category === '장판' ? '/m' : ''}` : "상담 필요"}
                                </div>
                                <div className="item-total-cell text-right">
                                  {hasPrice ? `${(item.unit_price * item.quantity).toLocaleString()}원` : "-"}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="details-total-summary">
                          <span>최종 합계 금액</span>
                          <strong>{order.total_amount?.toLocaleString()}원</strong>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
