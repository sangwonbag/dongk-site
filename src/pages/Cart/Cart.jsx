import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { useEstimateCart } from "../../contexts/EstimateCartContext";
import { useAuth } from "../../contexts/AuthContext";
import { Trash2, Plus, Minus, ArrowLeft, ShoppingBag } from "lucide-react";
import { EmptyState } from "../../components/ui";
import { formatFlooringProductName } from "../../utils/brandUtils";
import { getProductPyeong, calculateDecorTilePyeong } from "../../utils/shippingUtils";
import { isDecoTile } from "../../utils/decotileUtils";
import { isMaterialItem, isAccessoryItem } from "../../utils/productClassification";
import SEO from "../../components/seo/SEO";
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from "../../config/categoryConfig";
import { isProductSoldOut } from "../../utils/soldOutUtils";
import { getProductImageUrl } from "../../utils/productImageResolver";
import {
  saveSelectedCartIds,
  clearSelectedCartIds,
} from "../../utils/businessVerificationUtils";
import "./Cart.css";

export default function Cart() {
  const nav = useNavigate();
  const { cartItems, updateQuantity, removeFromCart, clearCart, removePendingDirectOrder } = useEstimateCart();
  const { user: currentUser, isBusinessVerified, openLoginModal, openBusinessModal } = useAuth();
  const showPrice = Boolean(currentUser?.isLoggedIn);
  const [deselectedIds, setDeselectedIds] = useState([]);

  const selectedIds = useMemo(
    () => cartItems.map((i) => i.id).filter((id) => !deselectedIds.includes(id)),
    [cartItems, deselectedIds]
  );

  const toggleSelectItem = (id) => {
    setDeselectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isAllSelected = cartItems.length > 0 && selectedIds.length === cartItems.length;
  const toggleSelectAll = () => {
    if (isAllSelected) {
      setDeselectedIds(cartItems.map((i) => i.id));
    } else {
      setDeselectedIds([]);
    }
  };

  // Utilized common getProductPyeong from shippingUtils

  // Helper to parse price string/number cleanly
  const parsePrice = (priceVal) => {
    if (priceVal === undefined || priceVal === null) return 0;
    if (typeof priceVal === 'number') return priceVal;
    
    const cleanStr = String(priceVal).replace(/[^0-9]/g, "");
    const parsed = parseInt(cleanStr, 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Filter active payable cart items (excluding hidden sub-materials when feature flag is active)
  const payableCartItems = HIDE_SUB_MATERIALS 
    ? cartItems.filter(item => !isSubMaterialCategory(item)) 
    : cartItems;
  const hasHiddenSubMaterialsInCart = HIDE_SUB_MATERIALS && cartItems.some(item => isSubMaterialCategory(item));

  const totalItemsCount = cartItems.length;
  
  const getDisplayTotalQtyText = () => {
    const materialItemsOnly = payableCartItems.filter(isMaterialItem);
    const accessoryItemsOnly = payableCartItems.filter(isAccessoryItem);

    const tileOrFloorQty = materialItemsOnly
      .filter(item => item.category !== "장판" && item.category !== "벽지")
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
    const rollOrMQty = materialItemsOnly
      .filter(item => item.category === "장판" || item.category === "벽지")
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
    const accQty = accessoryItemsOnly
      .reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
      
    const totalPyeong = materialItemsOnly
      .filter(item => item.category !== "장판" && item.category !== "벽지")
      .reduce((sum, item) => sum + getProductPyeong(item), 0);
    
    const parts = [];
    if (tileOrFloorQty > 0) parts.push(`${tileOrFloorQty}박스(${Math.round(totalPyeong)}평)`);
    if (rollOrMQty > 0) parts.push(`${rollOrMQty}M`);
    if (accQty > 0) parts.push(`부자재 ${accQty}개`);
    return parts.join(" / ") || "0박스";
  };

  const getItemUnitPrice = (item, qty) => {
    const basePrice = parsePrice(item.price);
    const brand = item.brand || "";
    const name = item.name || "";
    const line = item.line || "";
    const spec = item.spec || (item.specs && item.specs.size) || "";
    const isSeoulCozyNarrow = brand === '서울' && (line.includes('소폭') || name.includes('소폭') || spec.includes('53'));
    if (isSeoulCozyNarrow && qty >= 10) {
      return 73000;
    }
    return basePrice;
  };

  const calculateSubtotal = () => {
    return payableCartItems.reduce((sum, item) => {
      const qty = parseInt(item.quantity) || 1;
      const price = getItemUnitPrice(item, qty);
      return sum + (price * qty);
    }, 0);
  };

  // Flag if any item requires consulting (price is 0 or null)
  const hasUnpricedItems = payableCartItems.some(item => {
    const price = parsePrice(item.price);
    return price <= 0;
  });

  // Action handlers (선택상품 구매하기 / 전체상품 구매하기 공통 검증 + 사업자 인증 게이트)
  const startCartPurchase = (mode = "all") => {
    if (!currentUser) {
      openLoginModal();
      return;
    }

    const targetList =
      mode === "selected"
        ? payableCartItems.filter((item) => selectedIds.includes(item.id))
        : payableCartItems;

    if (targetList.length === 0) {
      alert(
        mode === "selected"
          ? "구매할 상품을 1개 이상 선택해 주세요."
          : "장바구니에 담긴 상품이 현재 판매 중단(부자재)되었거나 구매 가능한 자재가 없습니다."
      );
      return;
    }

    const soldOutItems = targetList.filter(isProductSoldOut);
    if (soldOutItems.length > 0) {
      const names = soldOutItems.map(i => i.name || i.product_name).join(', ');
      alert(`선택한 상품에 현재 일시 품절된 자재가 포함되어 있어 주문을 진행할 수 없습니다.\n[품절 자재: ${names}]\n품절 상품을 제외하거나 삭제한 후 진행해 주세요.`);
      return;
    }

    const unpricedInTarget = targetList.some((item) => parsePrice(item.price) <= 0);
    if (unpricedInTarget) {
      alert("선택한 상품에 가격 확인이 필요한 자재가 포함되어 있습니다.\n해당 상품을 제외하시거나 견적 요청을 진행해 주세요.");
      return;
    }

    // 장바구니 주문이므로 이전 바로구매 임시 데이터는 정리
    removePendingDirectOrder();

    const targetIds = targetList.map((i) => i.id);
    if (mode === "selected" && targetIds.length < payableCartItems.length) {
      saveSelectedCartIds(targetIds);
    } else {
      clearSelectedCartIds();
    }

    // 구매 단계에서 사업자 인증 확인
    if (!isBusinessVerified) {
      openBusinessModal({
        mode: mode === "selected" ? "cartSelected" : "cartAll",
        selectedIds: targetIds,
        returnTo: "/checkout",
      });
      return;
    }

    nav("/checkout", {
      state: {
        purchaseMode: "cart",
        selectedCartIds: mode === "selected" ? targetIds : null,
      },
    });
  };

  const handleProceedOrder = () => startCartPurchase("all");
  const handleProceedSelectedOrder = () => startCartPurchase("selected");

  const handleProceedEstimate = () => {
    if (!currentUser) {
      openLoginModal();
      return;
    }

    // Navigates to estimate request, passing the current cart items in history state (for future extensions)
    nav("/estimate/request", { state: { fromCart: true, cartItems } });
  };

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
    <MainLayout>
      <SEO title="장바구니 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/cart" />
      <div className="cart-page-container">
        {/* 장바구니 헤더 */}
        <div className="cart-header">
          <h1>장바구니</h1>
          <p>선택하신 자재를 확인하고 견적문의 또는 간편 주문을 진행해 보세요.</p>
        </div>

        {totalItemsCount === 0 ? (
          <EmptyState 
            title="장바구니에 담긴 자재가 없습니다" 
            description="다양한 브랜드와 규격의 고품질 데코타일, 장판, 친환경 바닥재를 담아보세요." 
            actionLabel="자재 보러가기"
            onAction={() => nav("/materials")}
          />
        ) : (
          <>
            {/* 상단 요약 바 */}
            <div className="cart-header-summary">
              <div className="summary-stats">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', marginRight: '8px', fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleSelectAll}
                  />
                  <span>전체 선택 ({selectedIds.length}/{totalItemsCount})</span>
                </label>
                <span className="divider-bar">|</span>
                총 수량 <strong>{getDisplayTotalQtyText()}</strong>
                <span className="divider-bar">|</span>
                상품금액 <strong>{showPrice ? `${calculateSubtotal().toLocaleString()}원` : '가격문의'}</strong>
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
                <strong>⚠️ 안내:</strong> 장바구니에 단가 미정("가격문의") 자재가 포함되어 있습니다. 
                해당 자재는 최종 금액 계산에 합산되지 않으며, 즉시 주문 진행이 불가합니다. 
                가격을 문의하시려면 <strong>견적 요청하기</strong>를 이용해 주시기 바랍니다.
              </div>
            )}

            {/* 메인 장바구니 스플릿 레이아웃 */}
            <div className="cart-layout">
              {/* 왼쪽: 상품 리스트 */}
              <div className="cart-left-section">
                <div className="cart-item-list">
                  {cartItems.map((item) => {
                    const isSubMat = HIDE_SUB_MATERIALS && isSubMaterialCategory(item);
                    const qty = parseInt(item.quantity) || 1;
                    const price = getItemUnitPrice(item, qty);
                    const itemSpec = item.spec || item.specs?.size || "표준규격";
                    const itemPacking = item.packing || item.specs?.packing || "1박스 단위";
                    const isRollOrM = item.category === "장판" || item.category === "벽지";
                    let itemQtyDesc = isRollOrM ? `${qty}M` : `${qty}박스 (약 ${qty}평 시공용)`;
                    if (isDecoTile(item)) {
                      itemQtyDesc = `${qty}박스 (${qty}평)`;
                    } else if (item.brand === '스완' && item.category === '카페트타일') {
                      const pyeong = getProductPyeong(item);
                      const sqm = qty * 4;
                      itemQtyDesc = `${qty}박스 (약 ${pyeong.toFixed(2)}평 / ${sqm.toFixed(2)}㎡ 시공용)`;
                    }


                    return (
                      <div key={item.id} className="cart-item-card" style={isSubMat ? { opacity: 0.7, background: '#fcfcfc' } : {}}>
                        {/* 상품 선택 체크박스 */}
                        <div style={{ display: 'flex', alignItems: 'center', paddingRight: '4px' }}>
                          <input
                            type="checkbox"
                            aria-label={`${formatFlooringProductName(item)} 선택`}
                            checked={selectedIds.includes(item.id)}
                            onChange={() => toggleSelectItem(item.id)}
                            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                          />
                        </div>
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
                              onClick={() => updateQuantity(item.id, Math.max(1, qty - 1))}
                            >
                              <Minus size={14} />
                            </button>
                            <input 
                              type="number"
                              className="qty-input"
                              min="1"
                              value={qty}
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
                              onClick={() => updateQuantity(item.id, qty + 1)}
                            >
                              <Plus size={14} />
                            </button>
                          </div>

                          {/* 단가 및 상품별 합계금액 */}
                          <div className="cart-item-price-section">
                            {showPrice && price > 0 ? (
                              <>
                                <div className="price-unit-label">단가 ₩{price.toLocaleString()}원{item.category === '장판' ? '/m' : ''}</div>
                                <div className="price-total-label">₩{(price * qty).toLocaleString()}원</div>
                              </>
                            ) : (
                              <div className="price-inquiry-needed">가격문의 (상담필요)</div>
                            )}
                          </div>
                        </div>

                        {/* 개별 삭제 버튼 */}
                        <button 
                          type="button"
                          className="btn-delete-cart-item"
                          onClick={() => handleDeleteItem(item.id, item.name)}
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* 🚚 자재 화물 및 배송 조건 안내 배너 */}
                <div className="cart-shipping-notice-card">
                  <h4>🚚 자재 화물 및 배송 조건 안내</h4>
                  <ul>
                    <li><strong>출고지 기준:</strong> 모든 바닥재 및 벽지 자재는 <strong>경기 하남 물류창고</strong>에서 직출고됩니다.</li>
                    <li><strong>배송 운임:</strong> 자재의 무게 및 거리에 따라 운임비가 상이하므로, <strong>화물 착불(대신화물 또는 경동화물, 용달배송)</strong>을 기본 원칙으로 합니다.</li>
                    <li><strong>현장 하차 기준:</strong> 화물 차량 운송은 1층 하차가 기준이며, 현장 양중 작업 및 고층 엘리베이터 이동이 필요한 경우 시공팀 또는 현장 인력을 사전에 확보해 주셔야 합니다.</li>
                  </ul>
                </div>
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
                      <span>배송비</span>
                      <strong>
                        {calculateDecorTilePyeong(cartItems) >= 50 ? "0원 (무료배송)" : "별도 착불 청구"}
                      </strong>
                    </div>
                    {/* 데코타일 무료배송 D-day 안내 */}
                    {(() => {
                      const decotileBoxes = calculateDecorTilePyeong(cartItems);
                      const hasDecotile = cartItems.some(item => isDecoTile(item));
                      const remaining = 50 - decotileBoxes;
                      return (
                        <div className="cart-decotile-shipping-banner">
                          <span className="banner-title">데코타일 50평(50박스) 이상 무료배송</span>
                          {hasDecotile ? (
                            decotileBoxes >= 50 ? (
                              <span className="banner-status success">50평(50박스) 이상 무료배송이 적용되었습니다.</span>
                            ) : (
                              <span className="banner-status warning">무료배송까지 {remaining}박스({remaining}평) 남았습니다.</span>
                            )
                          ) : (
                            <span className="banner-status info">장바구니에 데코타일을 추가해 보세요.</span>
                          )}
                        </div>
                      );
                    })()}

                    <div className="summary-divider"></div>
                    <div className="summary-row-total">
                      <span>최종 예상금액</span>
                      <strong>{showPrice ? `${calculateSubtotal().toLocaleString()}원` : '견적문의'}</strong>
                    </div>
                    <p className="summary-vat-notice">* 부가세(VAT) 10% 별도 청구됩니다.<br />* 현장 거리 및 물량에 따라 화물 운임비가 책정됩니다.</p>
                  </div>

                  <div className="bank-transfer-info-box">
                    <strong>💳 무통장 입금 계좌</strong>
                    농협 301-0298-9197-81<br />
                    예금주: (주)동경바닥재
                  </div>

                  <div className="summary-buttons">
                    <button 
                      type="button"
                      className="btn-proceed-order"
                      onClick={handleProceedSelectedOrder}
                      disabled={selectedIds.length === 0}
                      style={{ backgroundColor: '#1e293b', borderColor: '#1e293b' }}
                    >
                      선택상품 구매하기 ({selectedIds.length}개)
                    </button>
                    <button 
                      type="button"
                      className="btn-proceed-order"
                      onClick={handleProceedOrder}
                      disabled={totalItemsCount === 0}
                    >
                      전체상품 구매하기
                    </button>
                    <button 
                      type="button"
                      className="btn-proceed-estimate"
                      onClick={handleProceedEstimate}
                      disabled={totalItemsCount === 0}
                    >
                      견적문의 접수하기
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}
