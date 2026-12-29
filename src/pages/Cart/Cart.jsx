import { getItemUnitPrice } from "../../utils/orderPricing.mjs";
import React from "react";
import { useNavigate } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import ConsultationLinks from "../../components/ui/ConsultationLinks";
import { useEstimateCart } from "../../contexts/EstimateCartContext";
import { useAuth } from "../../contexts/AuthContext";
import { Trash2, Plus, Minus } from "lucide-react";
import { EmptyState } from "../../components/ui";
import { formatFlooringProductName } from "../../utils/brandUtils";
import { getProductPyeong, getShippingQuote, SHIPPING_COD_NOTICE_TEXT } from "../../utils/shippingUtils.js";
import { DECOTILE_NOTICE_TEXT, DECOTILE_FREE_SHIPPING_BOXES, isDecoTile } from "../../utils/decotileUtils.js";
import { isMaterialItem, isAccessoryItem, getItemDisplayUnit } from "../../utils/productClassification";
import SEO from "../../components/seo/SEO";
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from "../../config/categoryConfig";
import { isProductSoldOut } from "../../utils/soldOutUtils";
import { getProductImageUrl } from "../../utils/productImageResolver";
import "./Cart.css";

export default function Cart() {
  const nav = useNavigate();
  const { cartItems, updateQuantity, removeFromCart, clearCart, removePendingDirectOrder } = useEstimateCart();
  const { user: currentUser } = useAuth();
  const loggedIn = Boolean(currentUser?.isLoggedIn);

  // Filter active payable cart items (excluding hidden sub-materials when feature flag is active)
  const payableCartItems = HIDE_SUB_MATERIALS 
    ? cartItems.filter(item => !isSubMaterialCategory(item)) 
    : cartItems;
  const hasHiddenSubMaterialsInCart = HIDE_SUB_MATERIALS && cartItems.some(item => isSubMaterialCategory(item));

  // Preview the default delivery choice using only items that can be ordered.
  const shippingQuote = getShippingQuote(payableCartItems);

  const totalItemsCount = cartItems.length;
  
  const getDisplayTotalQtyText = () => {
    const materialItemsOnly = payableCartItems.filter(isMaterialItem);
    const accessoryItemsOnly = payableCartItems.filter(isAccessoryItem);

    const tileOrFloorQty = materialItemsOnly
      .filter(item => item.category !== "장판" && item.category !== "벽지")
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
    const meterQty = materialItemsOnly.filter(item => item.category === "장판")
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
    const rollQty = materialItemsOnly.filter(item => item.category === "벽지")
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
    const accQty = accessoryItemsOnly
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
      
    const totalPyeong = materialItemsOnly
      .filter(item => item.category !== "장판" && item.category !== "벽지")
      .reduce((sum, item) => sum + getProductPyeong(item), 0);
    
    const parts = [];
    if (tileOrFloorQty > 0) parts.push(`${tileOrFloorQty}박스(${Math.round(totalPyeong)}평)`);
    if (meterQty > 0) parts.push(`${meterQty}m`);
    if (rollQty > 0) parts.push(`${rollQty}롤`);
    if (accQty > 0) parts.push(`부자재 ${accQty}개`);
    return parts.join(" / ") || "0박스";
  };

  // Cart and checkout use the same VAT-inclusive unit price and quantity rules.
  const hasUnpricedItems = payableCartItems.some(item => getItemUnitPrice(item, item.quantity) <= 0);
  const subtotal = payableCartItems.reduce((sum, item) => {
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    return sum + getItemUnitPrice(item, qty) * qty;
  }, 0);
  const totalText = subtotal > 0 ? `${subtotal.toLocaleString("ko-KR")}원` : hasUnpricedItems ? "견적문의" : "—";
  const totalLabel = hasUnpricedItems && subtotal > 0 ? "가격 확인된 상품 합계" : "상품 합계";
  const hasSoldOutItems = payableCartItems.some(isProductSoldOut);
  const canOrder = payableCartItems.length > 0 && !hasUnpricedItems && !hasSoldOutItems;
  const handleProceedOrder = () => {
    if (!canOrder) return;
    // Explicit cart order must never resume an old direct purchase.
    removePendingDirectOrder();
    nav("/checkout", { state: { purchaseMode: "cart" } });
  };
  const quoteState = payableCartItems.length ? { fromCart: true, cartItems: payableCartItems } : undefined;
  const handleProceedEstimate = () => nav("/estimate/request", { state: quoteState });

  const handleDeleteItem = (id, name) => {
    if (window.confirm(`“${name}” 상품을 장바구니에서 삭제할까요?`)) {
      removeFromCart(id);
    }
  };

  const handleClearCart = () => {
    if (window.confirm("장바구니를 모두 비울까요?")) {
      clearCart();
    }
  };

  return (
    <MainLayout hideFloatingContact quoteState={quoteState}>
      <SEO title="장바구니 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/cart" />
      <div className="cart-page-container">
        {/* 장바구니 헤더 */}
        <div className="cart-header">
          <h1>장바구니</h1>
          <p>첫 주문은 로그인 후 사업자등록증을 올리면 자동으로 확인해요. 견적문의는 로그인 없이 가능해요.</p>
        </div>

        {totalItemsCount === 0 ? (
          <div className="cart-empty-actions">
            <EmptyState
              title="아직 담은 자재가 없어요"
              description="품번을 모르셔도 견적문의에서 자재 추천을 요청할 수 있어요."
              actionLabel="자재 찾기"
              onAction={() => nav("/materials")}
            />
            <button type="button" className="btn-proceed-estimate" onClick={handleProceedEstimate}>자재 선택 없이 무료 견적문의</button>
            <ConsultationLinks />
          </div>
        ) : (
          <>
            {/* 상단 요약 바 */}
            <div className="cart-header-summary">
              <div className="summary-stats">
                <span>선택 상품 <strong>{totalItemsCount}종</strong></span>
                <span>총 수량 <strong>{getDisplayTotalQtyText()}</strong></span>
                <span>{totalLabel} (부가세 포함) <strong>{totalText}</strong></span>
              </div>
              <div className="summary-actions-top">
                <button className="btn-shopping-continue" onClick={() => nav("/materials")}>
                  계속 쇼핑하기
                </button>
                <button 
                  className="btn-cart-clear-all" 
                  onClick={handleClearCart}
                  disabled={totalItemsCount === 0}
                >
                  전체 비우기
                </button>
              </div>
            </div>

            {/* 부자재 일시 중단 안내 배너 */}
            {hasHiddenSubMaterialsInCart && (
              <div className="price-warning-banner" style={{ background: '#fef2f2', borderColor: '#fca5a5', color: '#991b1b', marginBottom: '16px' }}>
                <strong>⚠️ 안내:</strong> 장바구니에 포함된 부자재 상품은 현재 일시적으로 판매가 중단되었습니다. 신규 주문 결제 금액에서 제외됩니다.
              </div>
            )}

            {/* 가격 확인 필요 알림 배너 */}
            {hasUnpricedItems && (
              <div className="price-warning-banner">
                가격문의 상품은 합계에서 제외했어요. 전체 견적을 신청하거나 가격문의 상품을 빼고 주문해 주세요.
              </div>
            )}

            {hasSoldOutItems && <div className="price-warning-banner" role="status">품절 자재가 포함되어 있습니다. 견적문의로 입고 일정을 확인하거나 해당 자재를 제외해 주문해 주세요.</div>}
            {/* 메인 장바구니 스플릿 레이아웃 */}
            <div className="cart-layout">
              {/* 왼쪽: 상품 리스트 */}
              <div className="cart-left-section">
                <div className="cart-item-list">
                  {cartItems.map((item) => {
                    const isSubMat = HIDE_SUB_MATERIALS && isSubMaterialCategory(item);
                    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
                    const itemLabel = item.code || item.name || "상품";
                    const price = getItemUnitPrice(item, qty);
                    const itemSpec = item.spec || item.specs?.size || "표준규격";
                    const itemPacking = item.packing || item.specs?.packing || "1박스 단위";
                    let itemQtyDesc = `${qty}${getItemDisplayUnit(item)}`;
                    if (isDecoTile(item) && isMaterialItem(item)) {
                      itemQtyDesc = `${qty}박스 (${qty}평)`;
                    } else if (item.brand === '스완' && item.category === '카페트타일') {
                      const pyeong = getProductPyeong(item);
                      const sqm = qty * 4;
                      itemQtyDesc = `${qty}박스 (약 ${pyeong.toFixed(2)}평 / ${sqm.toFixed(2)}㎡ 시공용)`;
                    }


                    return (
                      <div key={item.id} className="cart-item-card" style={isSubMat ? { opacity: 0.7, background: '#fcfcfc' } : {}}>
                        {/* 상품 이미지 */}
                        <div className="cart-item-img-wrapper">
                          <img 
                            className="cart-item-img"
                            src={getProductImageUrl(item)} 
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "/images/no-image.svg"; }}
                          />
                        </div>

                        {/* 상세 내용 */}
                        <div className="cart-item-details">
                          <div className="cart-item-badge-row">
                            {item.brand && <span className="badge-brand">
                              {(() => {
                                const b = (item.brand || "").trim();
                                return (b.includes("현대") || b.includes("Hyundai")) ? "현대" 
                                     : (b.includes("KCC")) ? "KCC" 
                                     : (b.includes("LX") || b.includes("LG") || b.includes("하우시스")) ? "LX" 
                                     : b;
                              })()}
                            </span>}
                            {item.category && <span className="badge-category">{item.category}</span>}
                            {isProductSoldOut(item) && <span className="badge-category" style={{ background: '#495057', color: '#ffffff', fontWeight: 700 }}>일시 품절</span>}
                            {isSubMat && <span className="badge-category" style={{ background: '#ef4444', color: '#ffffff', fontWeight: 700 }}>구매 불가 (판매 중단)</span>}
                          </div>
                          <h4 className="cart-item-name">
                            {formatFlooringProductName(item)}
                            {item.selectedSize && ` / ${item.selectedSize}`}
                          </h4>
                          <div className="cart-item-meta">
                            {item.code && item.code !== "" && <span>코드: <strong>{item.code}</strong></span>}
                            {item.category === "장판" && (
                              <>
                                <span>라인업: <strong>{item.line || "정보 없음"}</strong></span>
                                <span>두께: <strong>{item.thickness || item.specs?.thickness || "두께 정보 없음"}</strong></span>
                              </>
                            )}
                            <span>규격: <strong>{itemSpec}</strong></span>
                            <span>구성: <strong>{itemPacking}</strong></span>
                            <span className="unit-conversion-lbl">소요량: <strong className="text-highlight">{itemQtyDesc}</strong></span>
                          </div>
                        </div>

                        {/* 수량 조절기 및 가격 표시 (모바일 대응 묶음 행) */}
                        <div className="cart-item-card-row-mobile">
                          {/* 수량 조절 */}
                          <div className="qty-control-box">
                            <button 
                              type="button" 
                              className="qty-btn"
                              aria-label={`${itemLabel} 수량 줄이기`}
                              disabled={qty <= 1}
                              onClick={() => updateQuantity(item.id, Math.max(1, qty - 1))}
                            >
                              <Minus size={14} />
                            </button>
                            <input 
                              type="number"
                              className="qty-input"
                              aria-label={`${itemLabel} 주문 수량`}
                              inputMode="numeric"
                              min="1"
                              step="1"
                              value={item.quantity === "" ? "" : qty}
                              onChange={(e) => updateQuantity(item.id, e.target.value === "" ? "" : Math.max(1, parseInt(e.target.value, 10) || 1))}
                              onBlur={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (isNaN(val) || val < 1) {
                                  updateQuantity(item.id, 1);
                                }
                              }}
                            />
                            <button 
                              type="button" 
                              className="qty-btn"
                              aria-label={`${itemLabel} 수량 늘리기`}
                              onClick={() => updateQuantity(item.id, qty + 1)}
                            >
                              <Plus size={14} />
                            </button>
                          </div>

                          {/* 단가 및 상품별 합계금액 */}
                          <div className="cart-item-price-section">
                            {price > 0 ? (
                              <>
                                <div className="price-unit-label">단가 {price.toLocaleString("ko-KR")}원</div>
                                <div className="price-total-label">{(price * qty).toLocaleString("ko-KR")}원</div>
                              </>
                            ) : (
                              <div className="price-inquiry-needed">가격문의</div>
                            )}
                          </div>
                        </div>

                        {/* 개별 삭제 버튼 */}
                        <button 
                          type="button"
                          className="btn-delete-cart-item"
                          aria-label={`${itemLabel} 장바구니에서 삭제`}
                          onClick={() => handleDeleteItem(item.id, item.name)}
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* 🚚 자재 화물 및 배송 조건 안내 배너 */}
                <details className="cart-shipping-notice-card">
                  <summary>출고지와 배송·하차 안내</summary>
                  <ul>
                    <li><strong>출고지 기준:</strong> 모든 바닥재 및 벽지 자재는 <strong>경기 하남 물류창고</strong>에서 직출고됩니다.</li>
                    <li><strong>배송 운임:</strong> {SHIPPING_COD_NOTICE_TEXT} 운임은 자재의 무게 및 거리에 따라 달라집니다.</li>
                    <li><strong>묶음 배송:</strong> 동일 브랜드 상품만 함께 배송됩니다. 브랜드마다 무료배송 기준과 운임이 별도로 적용됩니다.</li>
                    <li><strong>현장 하차 기준:</strong> 화물 차량 운송은 1층 하차가 기준이며, 현장 양중 작업 및 고층 엘리베이터 이동이 필요한 경우 시공팀 또는 현장 인력을 사전에 확보해 주셔야 합니다.</li>
                  </ul>
                </details>
              </div>

              {/* 오른쪽: 주문 요약 및 진행 박스 */}
              <div className="cart-right-section">
                <div className="cart-summary-sticky-card">
                  <h3>주문 요약</h3>
                  <div className="summary-rows">
                    <div className="summary-row-item">
                      <span>상품 종류</span>
                      <strong>{totalItemsCount}종</strong>
                    </div>
                    <div className="summary-row-item">
                      <span>총 수량 / 평수</span>
                      <strong>{getDisplayTotalQtyText()}</strong>
                    </div>
                    <div className="summary-row-item">
                      <span>기본 배송비</span>
                      <strong>
                        {shippingQuote.feeLabel}
                      </strong>
                    </div>
                    <div className="cart-decotile-shipping-banner">
                      {shippingQuote.groups.some(group => group.decotileBoxes > 0) && (
                        <span className="banner-title">{DECOTILE_NOTICE_TEXT}</span>
                      )}
                      {shippingQuote.isSplit && <span className="banner-status info">브랜드별로 나눠 배송하며 운임도 따로 계산해요.</span>}
                      {shippingQuote.groups.map(group => (
                        <div key={group.id} className={`banner-status ${group.feeStatus === "free" ? "success" : "warning"}`}>
                          <strong>{group.brandLabel}</strong>
                          {group.decotileBoxes > 0 && <span> · 데코타일 {group.decotileBoxes}박스({group.decotileBoxes}평)</span>}
                          <div>{group.feeLabel}</div>
                          {!group.eligible && group.brand && group.decotileBoxes > 0 && (
                            <div>{Math.max(0, DECOTILE_FREE_SHIPPING_BOXES - group.decotileBoxes)}박스 추가 시 이 브랜드 배송 무료</div>
                          )}
                        </div>
                      ))}
                      <span className="banner-status info">수령 방법은 주문 단계에서 변경할 수 있어요.</span>
                    </div>

                    <div className="summary-divider"></div>
                    <div className="summary-row-total" aria-live="polite" aria-atomic="true">
                      <span>{totalLabel}</span>
                      <strong>{totalText}</strong>
                    </div>
                    <p className="summary-vat-notice">
                      부가세 10% 포함{shippingQuote.hasCod && " · 착불 운임은 수령 시 별도 결제"}
                    </p>
                  </div>

                  {canOrder && <p className="cart-next-hint">주문 접수 후 안내된 계좌로 입금하거나 매장에 방문해 결제해 주세요.</p>}

                  <div className={`summary-buttons ${!canOrder ? "quote-first" : ""}`}>
                    <button 
                      className="btn-proceed-order"
                      onClick={handleProceedOrder}
                      disabled={!canOrder}
                    >
                      {!canOrder ? "주문 불가" : loggedIn ? "주문하기" : "로그인 후 주문"}
                      {canOrder && <span className="cart-mobile-total">{totalText}</span>}
                    </button>
                    <button 
                      className="btn-proceed-estimate"
                      onClick={handleProceedEstimate}
                    >
                      무료 견적문의
                    </button>
                  </div>
                  <ConsultationLinks items={payableCartItems} />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}
