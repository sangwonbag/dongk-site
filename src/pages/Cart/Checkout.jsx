import { getItemUnitPrice, includedAmounts } from "../../utils/orderPricing.mjs";
import { deliveryDateError, koreaClock } from "../../utils/checkoutDelivery.mjs";
import RecentDeliveries from "./RecentDeliveries";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { useEstimateCart } from "../../contexts/EstimateCartContext";
import { useAuth } from "../../contexts/AuthContext";
import { getCurrentUser } from "../../lib/auth";
import { verifyReorderPrices } from "../../services/reorderService";
import { reorderStateOwned } from "../../utils/reorder.mjs";
import { createOrder } from "../../services/orderService";
import { sendOrderNotification } from "../../services/notificationService";
import { OFFICE_ADDRESS, OFFICE_PHONE } from "../../constants/contact";
import { fetchAllProducts } from "../../utils/supabaseFetcher";
import { formatFlooringProductName } from "../../utils/brandUtils";
import { ImagePlaceholder } from "../../components/ui";
import {
  calculateDecorTilePyeong,
  getShippingQuote,
  getShippingOrderFields,
  resolveDeliveryPreference,
  DELIVERY_PREFERENCE_STORAGE_KEY
} from "../../utils/shippingUtils.js";
import { DELIVERY_NOTE } from "../../utils/quoteHandoff.mjs";
import { 
  isAccessoryItem, 
  isMaterialItem, 
  getItemDisplayUnit
} from "../../utils/productClassification";
import SEO from "../../components/seo/SEO";
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from "../../config/categoryConfig";
import { isProductSoldOut } from "../../utils/soldOutUtils";
import BusinessOrderVerification from "../../components/checkout/BusinessOrderVerification";
import { mayOrder, readBusinessOrderStatus } from "../../components/checkout/businessVerification";
import { getProductImageUrl } from "../../utils/productImageResolver";
import { seedQuoteItems, receiverForDelivery, checkoutFieldError, isUncertainOrderError, getPendingAttempt, setPendingAttempt, clearPendingAttempt } from "../../utils/quickOrder.mjs";
import ConfirmedQuoteCheckout from "./ConfirmedQuoteCheckout";
import "./Checkout.css";

const DELIVERY_TIME_OPTIONS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00",
  "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00"
];

export default function Checkout() {
  const location = useLocation();
  const { user } = useAuth();
  if (location.state?.purchaseMode === "confirmedQuote") {
    return <ConfirmedQuoteCheckout key={location.key} />;
  }
  return <CartCheckout key={location.key + ":" + (user?.id || "guest")} />;
}

function CartCheckout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { 
    cartItems: globalCartItems, 
    clearCart, 
    getPendingDirectOrder, 
    removePendingDirectOrder,
    addToCart,
    removeFromCart,
    updateQuantity
  } = useEstimateCart();
  const { user, loading: authLoading, openLoginModal } = useAuth();

  const hasAutoOpened = useRef(false);
  const isReorder = location.state?.purchaseMode === "reorder";

  // 바로구매용 임시 품목 상태 결정
  const [checkoutItems, setCheckoutItems] = useState([]);
  const [isDirectOrder, setIsDirectOrder] = useState(false);

  const draft = isReorder && location.state?.reorderDraft?.ownerId === user?.id ? location.state.reorderDraft : null;
  const remaining = draft && Array.isArray(location.state?.remainingQuoteItems) ? location.state.remainingQuoteItems : [];
  const reselect = () => isReorder ? navigate("/orders", {state:{reorderDraft:draft}}) : navigate("/cart");
  // 주문자 입력 정보
  const [customer, setCustomer] = useState({
    name: "",
    company_name: "",
    phone: "",
    email: "",
    address: "",
    address_detail: "",
    delivery_date: "",
    delivery_time: "",
    memo: "",
  });

  const [paymentMethod, setPaymentMethod] = useState("계좌이체"); // 계좌이체 | 동경바닥재 방문결제
  const [hasElevator, setHasElevator] = useState(""); // optional: "" | yes | no
  const [needCarry, setNeedCarry] = useState(""); // optional: "" | yes | no
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [uncertainOrder, setUncertainOrder] = useState(false);
  const [payerName, setPayerName] = useState("");
  const [extraFieldsOpen, setExtraFieldsOpen] = useState(false);
  const [addressNotice, setAddressNotice] = useState("");
  const [invalidField, setInvalidField] = useState("");
  const clock = koreaClock();
  function chooseDelivery(site) {
    setCustomer(prev => ({ ...prev, ...site }));
    setAddressNotice("최근 배송지를 불러왔어요. 받는 분과 이번 현장 주소를 확인해 주세요.");
    setErrorMsg("");
    setInvalidField("");
    setHasElevator("");
    setNeedCarry("");
    setFreightBranch({ name:"", address:"", phone:"" });
    setKyungdongBranch({ name:"", address:"", phone:"" });
  }
  const fieldProps = id => invalidField === id ? { "aria-invalid":true, "aria-describedby":"checkout-field-error" } : {};
  const fieldHelp = id => invalidField === id && errorMsg ? <span role="alert" id="checkout-field-error">{errorMsg}</span> : null;
  const errorBannerRef = useRef(null);
  useEffect(() => {
    setUncertainOrder(getPendingAttempt(sessionStorage, user?.id));
  }, [user?.id]);
  function reportOrderError(message, id) {
    setErrorMsg(message);
    setInvalidField(id || "");
    if (["customer_email", "customer_delivery_date", "customer_delivery_time"].includes(id)) setExtraFieldsOpen(true);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = id ? document.getElementById(id) : errorBannerRef.current;
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.focus({ preventScroll: true });
    }));
  }
  const [agreeOrderTerms, setAgreeOrderTerms] = useState(false);
  const [agreeDeliveryPrivacy, setAgreeDeliveryPrivacy] = useState(false);
  const [isOrderSuccess, setIsOrderSuccess] = useState(false);
  const isSubmittingRef = useRef(false);

  // --- 현장 배송 방식 및 부자재 추가 상태 ---
  const CARGO_BRANCHES = [
    { name: "대신화물 하남지점", address: "경기 하남시 서하남로 42", phone: "02-421-2321" },
    { name: "대신화물 성남지점", address: "경기 성남시 중원구 둔촌대로 100", phone: "031-744-1212" },
    { name: "대신화물 남양주지점", address: "경기 남양주시 일패동 15", phone: "031-591-3211" },
    { name: "대신화물 일산지점", address: "경기 고양시 일산동구 99", phone: "031-901-2211" },
    { name: "대신화물 인천지점", address: "인천 서구 백범로 200", phone: "032-581-9988" },
    { name: "대신화물 부산사상지점", address: "부산 사상구 대동로 300", phone: "051-311-8844" },
    { name: "대신화물 대구서구지점", address: "대구 서구 와룡로 500", phone: "053-561-3311" },
    { name: "대신화물 대전대덕지점", address: "대전 대덕구 대화로 12", phone: "042-622-1212" },
    { name: "대신화물 광주서구지점", address: "광주 서구 무진대로 23", phone: "062-361-9988" }
  ];

  const [allDbProducts, setAllDbProducts] = useState([]);
  const [showAllAccessories, setShowAllAccessories] = useState(false);
  const [accessoryQuantities, setAccessoryQuantities] = useState({});
  
  // sessionStorage-backed states for persistence on refresh
  const [preferredDeliveryMethod, setDeliveryMethod] = useState(() => {
    return resolveDeliveryPreference(
      sessionStorage.getItem(DELIVERY_PREFERENCE_STORAGE_KEY),
      sessionStorage.getItem("checkout_delivery_method")
    );
  });
  // Keep optional pickup details on reload only for the same signed-in account.
  function savedOption(key, fallback) {
    try {
      if (!user?.id || sessionStorage.getItem("checkout_options_owner") !== String(user.id)) return fallback;
      const value = JSON.parse(sessionStorage.getItem(key));
      if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback;
      return value && typeof value.name === "string" ? value : fallback;
    } catch { return fallback; }
  }
  const [freightBranch, setFreightBranch] = useState(() => savedOption("checkout_freight_branch", { name:"", address:"", phone:"" }));
  const [kyungdongBranch, setKyungdongBranch] = useState(() => savedOption("checkout_kyungdong_branch", { name:"", address:"", phone:"" }));
  const [customAccessories] = useState(() => savedOption("checkout_custom_accessories", []));

  const [showBranchModal, setShowBranchModal] = useState(false);
  const [branchSearch, setBranchSearch] = useState("");

  // Sync sessionStorage whenever state changes
  useEffect(() => {
    sessionStorage.setItem(DELIVERY_PREFERENCE_STORAGE_KEY, preferredDeliveryMethod);
  }, [preferredDeliveryMethod]);

  useEffect(() => {
    if (!user?.id || isOrderSuccess) return;
    try {
      sessionStorage.setItem("checkout_freight_branch", JSON.stringify(freightBranch));
      sessionStorage.setItem("checkout_kyungdong_branch", JSON.stringify(kyungdongBranch));
      sessionStorage.setItem("checkout_custom_accessories", JSON.stringify(customAccessories));
      sessionStorage.setItem("checkout_options_owner", String(user.id));
    } catch { /* form remains usable without storage */ }
  }, [user?.id, freightBranch, kyungdongBranch, customAccessories, isOrderSuccess]);

  // DB 부자재 상품 실시간 검색 적재
  useEffect(() => {
    if (HIDE_SUB_MATERIALS) return;
    async function loadDb() {
      try {
        const prod = await fetchAllProducts();
        setAllDbProducts(prod || []);
      } catch (e) {
        console.warn("DB products load failed, falling back to local search:", e);
      }
    }
    loadDb();
  }, []);

  // 자재/부자재 분류 및 계산 로직 분리
  const [invoiceRequested, setInvoiceRequested] = useState(false);
  const bankTransfer = paymentMethod === "계좌이체" || paymentMethod === "bank_transfer";
  const showInvoice = bankTransfer && invoiceRequested;
  const materialItems = useMemo(() => {
    return checkoutItems.filter(isMaterialItem);
  }, [checkoutItems]);

  const accessoryItems = useMemo(() => {
    return checkoutItems.filter(isAccessoryItem);
  }, [checkoutItems]);

  const materialQuantitySum = useMemo(() => {
    return materialItems.reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
  }, [materialItems]);

  const accessoryQuantitySum = useMemo(() => {
    return accessoryItems.reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);
  }, [accessoryItems]);

  const materialPyeongSum = useMemo(() => {
    return calculateDecorTilePyeong(materialItems);
  }, [materialItems]);

  // Keep an explicit customer choice; derive a valid method for this order on every render.
  // The full checkoutItems array also handles direct orders without borrowing the global cart.
  const shippingQuote = useMemo(
    () => getShippingQuote(checkoutItems, preferredDeliveryMethod),
    [checkoutItems, preferredDeliveryMethod]
  );
  const pickup = preferredDeliveryMethod === "pickup";
  const deliveryChoices = [
    { value: "auto", label: "브랜드별 기본배송", note: "조건 충족 브랜드 무료, 그 외 대신화물 착불" },
    { value: "cargo", label: "대신화물", note: "가까운 대신화물 지점 수령" },
    { value: "kyungdong", label: "경동화물", note: "가까운 경동화물 지점 수령" },
    { value: "quick", label: "퀵·용달", note: "재고 및 시간 확인 후 당일 배송 가능" },
    { value: "pickup", label: "직접 수령", note: "하남 사무실 · 방문 전 준비 완료 확인" }
  ];
  const freightGroups = shippingQuote.groups.filter(group => group.method === "cargo" || group.method === "kyungdong");
  const isFreightDelivery = freightGroups.length > 0;
  const isKyungdongDelivery = freightGroups.some(group => group.method === "kyungdong");
  const freightCarrierLabel = isKyungdongDelivery ? "경동화물" : "대신화물";
  const selectedFreightBranch = isKyungdongDelivery ? kyungdongBranch : freightBranch;
  const updateSelectedFreightBranch = isKyungdongDelivery ? setKyungdongBranch : setFreightBranch;

  // 2. 부자재 목록 및 동적 매칭 유틸리티
  const allAccessories = useMemo(() => {
    return allDbProducts.filter(p => {
      const catName = p.category || (p.categories && p.categories.name) || "";
      return catName === "부자재" && p.active;
    }).sort((a, b) => (a.sort_order || 999) - (b.sort_order || 999));
  }, [allDbProducts]);

  const recommendedAccessories = useMemo(() => {
    const hasDeco = checkoutItems.some(item => item.category === "데코타일");
    const hasJangpan = checkoutItems.some(item => item.category === "장판");
    const hasCarpet = checkoutItems.some(item => item.category === "카페트타일");

    const recommendedSlugs = new Set();

    if (hasDeco || hasJangpan) {
      recommendedSlugs.add('sub-bond-10kg');
      recommendedSlugs.add('sub-bond-4kg');
      recommendedSlugs.add('sub-bond-2kg');
      recommendedSlugs.add('sub-silicone-translucent');
      recommendedSlugs.add('sub-thin-separator');
      recommendedSlugs.add('sub-straight-separator');
      recommendedSlugs.add('sub-l-separator');
      recommendedSlugs.add('sub-nonslip-light-white');
      recommendedSlugs.add('sub-nonslip-light-gray');
      recommendedSlugs.add('sub-nonslip-light-darkwood');
      recommendedSlugs.add('sub-nonslip-heavy-lightwood');
      recommendedSlugs.add('sub-nonslip-heavy-darkwood');
      recommendedSlugs.add('sub-nonslip-heavy-gray');
    }

    if (hasCarpet) {
      recommendedSlugs.add('sub-bond-10kg');
      recommendedSlugs.add('sub-bond-4kg');
      recommendedSlugs.add('sub-bond-2kg');
      recommendedSlugs.add('sub-carpet-separator');
    }

    return allAccessories.filter(p => recommendedSlugs.has(p.id) || recommendedSlugs.has(p.slug) || recommendedSlugs.has(p.code));
  }, [allAccessories, checkoutItems]);

  const handleUpdateAccessoryQty = (id, newQty, inCart) => {
    if (newQty < 1) return;
    
    if (inCart) {
      if (isDirectOrder) {
        setCheckoutItems(prev => prev.map(item => 
          (item.id === id || item.product_id === id)
            ? { ...item, quantity: newQty, amount: (item.price || item.unit_price) * newQty }
            : item
        ));
      } else {
        updateQuantity(id, newQty);
      }
    } else {
      setAccessoryQuantities(prev => ({ ...prev, [id]: newQty }));
    }
  };

  const handleToggleAccessory = (product, qty, inCart) => {
    if (inCart) {
      if (isDirectOrder) {
        setCheckoutItems(prev => prev.filter(item => item.id !== product.id && item.product_id !== product.id));
      } else {
        removeFromCart(product.id);
      }
    } else {
      const price = product.price;
      const itemToAdd = {
        id: product.id,
        product_id: product.product_id,
        productId: product.product_id,
        thumbnail: product.image_url || product.image || "/images/no-image.svg",
        image: product.image_url || product.image || "/images/no-image.svg",
        brand: product.brand?.name || product.brand || "부자재",
        category: product.category?.name || product.category || "부자재",
        line: "부자재",
        name: product.name,
        product_name: product.name,
        code: product.product_code || product.code,
        product_code: product.product_code || product.code,
        spec: "표준규격",
        packing: product.unit || "개",
        price: price,
        unit_price: price,
        unit: product.unit || "개",
        quantity: qty,
        amount: price * qty
      };
      
      if (isDirectOrder) {
        setCheckoutItems(prev => [...prev, itemToAdd]);
      } else {
        addToCart(itemToAdd);
        updateQuantity(product.id, qty);
      }
    }
  };



  // 1. Initialize and sync checkout items
  useEffect(() => {
    if (loading || isOrderSuccess || authLoading) return;
    const explicitCart = location.state?.purchaseMode === "cart";
    const pendingDirect = explicitCart || isReorder ? null : (location.state?.buyNowItem || location.state?.directOrderItem || getPendingDirectOrder());
    let targetItems = [];
    let isDirect = false;

    if (isReorder) {
      if (!reorderStateOwned(location.state, user)) {
        setCheckoutItems([]);
        navigate("/orders", { replace: true });
        return;
      }
      targetItems = location.state.reorderItems;
      isDirect = true;
    } else if (!explicitCart && (location.state?.purchaseMode === "buyNow" || location.state?.isDirect || pendingDirect)) {
      if (pendingDirect) {
        targetItems = Array.isArray(pendingDirect) ? pendingDirect : [pendingDirect];
        isDirect = true;
      }
    }
    
    if (!isDirect) {
      targetItems = globalCartItems;
      isDirect = false;
    }

    if (HIDE_SUB_MATERIALS) {
      targetItems = (targetItems || []).filter(item => !isSubMaterialCategory(item));
    }

    // 주문 대상 품목이 없다면 리다이렉트
    if (!targetItems || targetItems.length === 0) {
      navigate(isReorder ? "/orders" : "/cart", { replace: true });
      return;
    }

    // 가격 확인 필요 상품 검사 및 차단
    const hasUnpriced = targetItems.some(item => {
      const price = getItemUnitPrice(item, item.quantity);
      return price <= 0;
    });

    if (hasUnpriced) {
      alert("장바구니에 가격 확인이 필요한 자재가 포함되어 있어 주문 진행이 불가합니다.\n해당 상품을 제외하시거나 견적 요청을 진행해 주세요.");
      navigate(isReorder ? "/orders" : "/cart");
      return;
    }

    setCheckoutItems(targetItems);
    setIsDirectOrder(isDirect);

    // 로그인하지 않은 사용자라면 로그인 유도 (인증 검사 완료 및 로컬 세션 확인 후)
    const activeUser = user || getCurrentUser();
    if (!activeUser && !authLoading) {
      if (!hasAutoOpened.current) {
        hasAutoOpened.current = true;
        openLoginModal();
      }
    }
  }, [globalCartItems, navigate, openLoginModal, location.state, getPendingDirectOrder, isOrderSuccess, loading, user, authLoading, isReorder]);

  // Account-specific prefill; late profile enrichment fills missing fields
  // without overwriting edits or carrying one account's address to another.
  const prefilledAccount = useRef(null);
  useEffect(() => {
    if (!user?.id || loading || isOrderSuccess) return;
    const changed = prefilledAccount.current && prefilledAccount.current !== user.id;
    prefilledAccount.current = user.id;
    setCustomer(prev => {
      const base = changed ? { name:"", company_name:"", phone:"", email:"", address:"", address_detail:"", delivery_date:"", delivery_time:"", memo:"" } : prev;
      return {
        ...base,
        name: base.name || (user.name === "회원" ? "" : user.name) || "",
        company_name: base.company_name || user.company_name || "",
        phone: base.phone || user.phone || "",
        email: base.email || user.email || "",
        address: base.address || user.address || "",
        address_detail: base.address_detail || user.address_detail || "",
      };
    });
    if (changed) { setAgreeOrderTerms(false); setAgreeDeliveryPrivacy(false); setPayerName(""); setInvoiceRequested(false); }
  }, [user, loading, isOrderSuccess]);

  const [showPostcodeLayer, setShowPostcodeLayer] = useState(false);
  const postcodeContainerRef = useRef(null);

  const handleAddressSearch = () => {
    setAddressNotice("");
    if (window.kakao?.Postcode) {
      setShowPostcodeLayer(true);
      return;
    }

    const scriptId = "kakao-postcode-script";
    let script = document.getElementById(scriptId);

    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
      script.async = true;
      script.onload = () => {
        if (window.kakao?.Postcode) {
          setShowPostcodeLayer(true);
        } else {
          setAddressNotice("주소 검색을 불러오지 못했어요. 배송주소를 직접 입력해 주세요.");
        }
      };
      script.onerror = () => {
        setAddressNotice("주소 검색을 불러오지 못했어요. 배송주소를 직접 입력해 주세요.");
        script.remove();
      };
      document.body.appendChild(script);
    } else {
      if (window.kakao?.Postcode) {
        setShowPostcodeLayer(true);
      } else {
        script.addEventListener("load", () => {
          if (window.kakao?.Postcode) {
            setShowPostcodeLayer(true);
          }
        });
      }
    }
  };

  useEffect(() => {
    if (!showPostcodeLayer || !postcodeContainerRef.current) return;

    const kakao = window.kakao;
    new kakao.Postcode({
      oncomplete: function (data) {
        const fullAddress =
          data.userSelectedType === "R" ? data.roadAddress : data.jibunAddress;

        setCustomer((prev) => ({
          ...prev,
          address: `(${data.zonecode}) ${fullAddress}`,
          address_detail: "",
        }));

        setShowPostcodeLayer(false);
        setInvalidField("");
        setErrorMsg("");

        setTimeout(() => {
          document.getElementById("customer_address_detail")?.focus();
        }, 50);
      },
      width: "100%",
      height: "100%",
    }).embed(postcodeContainerRef.current);
  }, [showPostcodeLayer]);



  const materialTotalAmount = useMemo(() => {
    return materialItems.reduce((sum, item) => {
      const qty = Math.max(1, parseInt(item.quantity) || 1);
      const price = getItemUnitPrice(item, qty);
      return sum + (price * qty);
    }, 0);
  }, [materialItems]);

  const accessoryTotalAmount = useMemo(() => {
    return accessoryItems.reduce((sum, item) => {
      const qty = Math.max(1, parseInt(item.quantity) || 1);
      const price = getItemUnitPrice(item, qty);
      return sum + (price * qty);
    }, 0);
  }, [accessoryItems]);

  const calculateTotal = () => {
    return materialTotalAmount + accessoryTotalAmount;
  };

  const { vat: invoiceVat, supply: invoiceSupply, gross: invoiceGross } = includedAmounts(calculateTotal());

  // Keep verification bound to the active account, not a previous login.
  const verificationUserId = user?.id;
  const verificationSequence = useRef(0);
  const [businessCheck, setBusinessCheck] = useState(null);
  async function refreshBusinessCheck() {
    if (!verificationUserId) return;
    const seq = ++verificationSequence.current;
    if (user?.inquiryOperator) {
      setBusinessCheck({ userId: verificationUserId, failed: true, customerLoginRequired: true });
      return;
    }
    setBusinessCheck({ userId: verificationUserId, loading: true });
    try {
      const gate = await readBusinessOrderStatus();
      if (seq === verificationSequence.current) setBusinessCheck({ userId: verificationUserId, gate });
    } catch (err) {
      const authError = ["42501", "PGRST301", "PGRST302", "PGRST303", "401", "403"].includes(String(err?.code || err?.status || ""));
      if (seq === verificationSequence.current) setBusinessCheck({ userId: verificationUserId, failed: true, customerLoginRequired: authError });
    }
  }
  useEffect(() => {
    if (verificationUserId) void refreshBusinessCheck();
    return () => { verificationSequence.current += 1; };
  }, [verificationUserId, user?.inquiryOperator]);
  const activeBusinessCheck = businessCheck?.userId === verificationUserId ? businessCheck : null;

  // 주문 실행
  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    if (loading || isSubmittingRef.current || isOrderSuccess) {
      console.warn("[Checkout] 이미 주문 처리 중이거나 완료된 주문입니다. 중복 요청을 방지합니다.");
      return;
    }

    if (uncertainOrder || getPendingAttempt(sessionStorage, user?.id)) {
      reportOrderError("최근 주문 요청의 결과를 먼저 주문내역에서 확인해 주세요.");
      setUncertainOrder(true);
      return;
    }
    const activeLock = sessionStorage.getItem("order_submitting_lock");
    if (activeLock && Date.now() - parseInt(activeLock, 10) < 6000) {
      reportOrderError("최근 접수 요청을 확인 중입니다. 잠시 후 주문내역을 확인해 주세요.");
      return;
    }

    setErrorMsg("");
    setInvalidField("");

    // 로그인 여부 검사
    if (!user?.isLoggedIn) {
      openLoginModal();
      return;
    }

    if (isReorder && !reorderStateOwned(location.state, user)) {
      reportOrderError("계정이 변경되었습니다. 주문내역에서 다시 선택해 주세요.");
      return;
    }

    if (!mayOrder(activeBusinessCheck?.gate)) {
      reportOrderError("사업자등록증 제출 상태를 확인한 뒤 주문해 주세요.");
      return;
    }

    // 품절 자재 검사
    const soldOutItems = checkoutItems.filter(isProductSoldOut);
    if (soldOutItems.length > 0) {
      const names = soldOutItems.map(i => i.name || i.product_name).join(', ');
      reportOrderError(`품절 자재가 포함되어 있습니다: ${names}. 장바구니를 수정하거나 견적문의해 주세요.`);
      return;
    }

    const fieldError = checkoutFieldError(customer, pickup, agreeOrderTerms, agreeDeliveryPrivacy) || deliveryDateError(customer);
    if (fieldError) {
      reportOrderError(fieldError.message, fieldError.id);
      return;
    }

    // 가격 미정 상품 재검사
    const hasUnpriced = checkoutItems.some(item => {
      const price = getItemUnitPrice(item, item.quantity);
      return price <= 0;
    });

    if (hasUnpriced) {
      reportOrderError("가격 확인이 필요한 자재가 포함되어 있어 주문을 진행할 수 없습니다. 견적문의를 이용해 주세요.");
      return;
    }

    // Re-evaluate the actual order immediately before submission, including restored sessions.
    const orderShippingFields = getShippingOrderFields(checkoutItems, preferredDeliveryMethod);

    isSubmittingRef.current = true;
    try { sessionStorage.setItem("order_submitting_lock", Date.now().toString()); } catch { /* optional storage */ }
    setPendingAttempt(sessionStorage, user.id);
    setLoading(true);

    // 15초 안전 워치독 타이머 (네트워크 지연이나 예외 시 로딩 상태 자동 해제)
    const watchdogTimer = setTimeout(() => {
      if (isSubmittingRef.current) {
        console.warn("[Checkout] 주문 응답 확인 중 - 중복 요청 방지 유지");
        // The underlying RPC may still commit. Never enable a second submit
        // just because the client has waited too long.
        setErrorMsg("주문 접수 결과를 확인하고 있습니다. 중복 접수를 방지하려면 새로고침하지 말아 주세요.");
      }
    }, 15000);

    let createStarted = false;
    try {
      if (isReorder) await verifyReorderPrices(user.id, checkoutItems);
      // Check accessory recommendation shown/skipped
      const hasDeco = checkoutItems.some(item => item.category === "데코타일");
      const hasJangpan = checkoutItems.some(item => item.category === "장판");
      const hasWallpaper = checkoutItems.some(item => item.category === "벽지");
      const accShown = (hasDeco || hasJangpan || hasWallpaper);
      const addedAccQty = checkoutItems.filter(item => item.category === "부자재").length;
      const accSkipped = accShown && (addedAccQty === 0 && customAccessories.length === 0);

      // We append requested custom accessories to the final memo
      let customAccText = "";
      if (customAccessories.length > 0) {
        customAccText = `\n[상담요청 부자재] ${customAccessories.join(", ")}`;
      }

      const siteInfo = `[현장정보] 엘리베이터: ${hasElevator === "yes" ? "있음" : hasElevator === "no" ? "없음" : "미입력"} / 양중(계단운반): ${needCarry === "yes" ? "필요(운임협의)" : needCarry === "no" ? "불필요(1층하차)" : "미입력"}`;
      const invoiceNote = bankTransfer ? (showInvoice ? `[세금계산서 발행 요청] 예상 부가세 ${invoiceVat.toLocaleString()}원 / 포함 합계 ${invoiceGross.toLocaleString()}원\n` : "[세금계산서 미요청]\n") : "";
      const payerNote = bankTransfer && payerName.trim() ? `[입금자명: ${payerName.trim()}]\n` : "";
      const pickupNote = pickup ? "[직접 수령: 하남 사무실 · 방문 전 준비 확인]\n" : "";
      const actualSiteInfo = pickup ? "" : siteInfo;
      const finalMemo = `${invoiceNote}${payerNote}${pickupNote}${actualSiteInfo}\n[요청사항] ${customer.memo || "없음"}${customAccText}`;

      // Assemble customer payload
      const receiver = receiverForDelivery(customer, pickup, OFFICE_ADDRESS);
      const orderPayloadCustomer = {
        ...receiver,
        memo: finalMemo,
        
        // Every brand keeps its own shipment and fee decision.
        shipping_preference: preferredDeliveryMethod,
        ...orderShippingFields,
        shipping_address: `${receiver.address} ${receiver.address_detail || ""}`.trim(),
        
        // Freight branch details
        freight_branch_name: isFreightDelivery ? (selectedFreightBranch.name || null) : null,
        freight_branch_address: isFreightDelivery ? (selectedFreightBranch.address || null) : null,
        freight_branch_phone: isFreightDelivery ? (selectedFreightBranch.phone || null) : null,

        // Accessory flags
        accessory_recommendation_shown: accShown,
        accessory_recommendation_skipped: accSkipped
      };

      // 주문 생성 API 호출 (DB orders + order_items 삽입)
      createStarted = true;
      const orderData = await createOrder({
        cartItems: checkoutItems.map(item => ({ ...item, price: getItemUnitPrice(item, Math.max(1, parseInt(item.quantity) || 1)) })),
        customer: orderPayloadCustomer,
        paymentMethod,
        expectedOwnerId: user.id
      });

      clearTimeout(watchdogTimer);
      clearPendingAttempt(sessionStorage, user.id);
      setIsOrderSuccess(true);

      // 장바구니 및 바로구매 임시 정보 초기화
      try { if (!isReorder) removePendingDirectOrder(); } catch { /* optional storage */ }
      try {
        if (!isReorder) { localStorage.removeItem('buyNowItem'); sessionStorage.removeItem('buyNowItem'); }
      } catch (e) {
        console.error('Failed to remove buyNowItem', e);
      }

      if (!isDirectOrder) {
        try { await clearCart({ clearAll: true }); } catch (err) { console.warn("Completed order: cart cleanup failed", err); }
      }

      try {
        for (const key of [DELIVERY_PREFERENCE_STORAGE_KEY, "checkout_delivery_method", "checkout_freight_branch", "checkout_kyungdong_branch", "checkout_custom_accessories", "checkout_options_owner"]) sessionStorage.removeItem(key);
      } catch { /* completed order still remains stored on server */ }

      // 주문 접수 정보는 같은 탭에서만 백업 (새로고침 대비)
      try {
        localStorage.removeItem("last_completed_order");
        sessionStorage.setItem("last_completed_order", JSON.stringify({ id: orderData.id, user_id: user.id }));
      } catch (storageErr) {
        console.warn("[Checkout Warning] storage 저장 실패:", storageErr);
      }

      // 관리자 알림은 주문 자재 저장 후 서버 발송 대기열에서 처리합니다.
      // 고객이 입력한 이메일로 보내는 기존 주문 확인 메일은 유지합니다.
      if (customer.email && customer.email.trim()) {
        sendOrderNotification(orderData, "customer").catch(notifErr => {
          console.warn("[Checkout Warning] 고객 주문 확인 이메일 전송 예외:", notifErr);
        });
      }

      // 지체 없이 즉시 주문 완료 화면으로 전환
      navigate("/order-complete", { state: { order: { id: orderData.id, user_id: user.id }, remainingQuoteItems:remaining, remainingOwnerId:user.id }, replace: true });
    } catch (err) {
      clearTimeout(watchdogTimer);
      console.error("[Checkout Error]", err);
      if (createStarted && isUncertainOrderError(err)) {
        setUncertainOrder(true);
        reportOrderError("접수 결과를 확인하지 못했습니다. 주문내역에서 접수 여부를 먼저 확인해 주세요. 중복 접수를 막기 위해 재주문을 잠시 제한합니다.");
      } else {
        clearPendingAttempt(sessionStorage, user.id);
        reportOrderError(err.message || "주문 접수 중 문제가 발생했습니다. 다시 확인해 주세요.");
      }
    } finally {
      clearTimeout(watchdogTimer);
      try { sessionStorage.removeItem("order_submitting_lock"); } catch { /* optional storage */ }
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const getSortedBranches = () => {
    if (!customer.address) return CARGO_BRANCHES;
    
    // Extract words from address
    const addressWords = customer.address.split(/\s+/).map(w => w.replace(/[^가-힣a-zA-Z0-9]/g, ''));
    
    return [...CARGO_BRANCHES].map(branch => {
      let score = 0;
      addressWords.forEach(word => {
        if (word && word.length > 1) {
          if (branch.address.includes(word)) score += 2;
          if (branch.name.includes(word)) score += 1;
        }
      });
      return { ...branch, score };
    }).sort((a, b) => b.score - a.score);
  };

  // Keep only the current selection when the customer switches to a quote.
  const requestItemQuote = () => {
    if (!checkoutItems.length || loading || uncertainOrder || isOrderSuccess || getPendingAttempt(sessionStorage, user?.id)) return;
    const quoteItems = seedQuoteItems({ quoteItems: [...checkoutItems, ...remaining] });
    if (!quoteItems.length) return;
    if (isDirectOrder && !isReorder) {
      const pending = getPendingDirectOrder();
      if (pending?.id === checkoutItems[0]?.id) removePendingDirectOrder();
    }
    navigate("/estimate/request", { state: { quoteItems, workType: "자재만 구매", reorderDraft: draft } });
  };

  // A customer session is required to place orders.
  if (authLoading) {
    return <MainLayout hideFloatingContact><div className="checkout-page-container"><p role="status">주문 정보를 확인하고 있습니다…</p></div></MainLayout>;
  }
  if (isReorder && !reorderStateOwned(location.state, user)) {
    return <MainLayout hideFloatingContact><div className="checkout-page-container"><p role="status">주문내역에서 다시 선택해 주세요.</p><button type="button" className="btn-primary" onClick={() => navigate("/orders", { replace: true })}>주문내역</button></div></MainLayout>;
  }
  if (!user?.isLoggedIn) {
    return (
      <MainLayout hideFloatingContact>
        <SEO title="주문결제 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/checkout" />
        <div className="checkout-page-container" style={{ padding: "70px 20px", textAlign: "center" }}>
          <h1>주문 진행을 위해 로그인해 주세요</h1>
          <p style={{ margin: "16px 0 24px" }}>첫 주문에는 사업자등록증 확인이 필요해요. 견적문의는 로그인 없이 할 수 있어요.</p>
          <button type="button" onClick={openLoginModal} className="btn-primary">로그인</button>
          <button type="button" disabled={!checkoutItems.length} onClick={requestItemQuote} className="btn-secondary" style={{ marginLeft: "12px" }}>선택한 자재로 무료 견적</button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout hideFloatingContact>
      <SEO title="주문결제 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/checkout" />
      <div className="checkout-page-container">
        {/* 주문서 헤더 */}
        <div className="checkout-header">
          {isDirectOrder ? (
            <span className="order-type-badge direct-buy">{isReorder ? "이전 주문 재주문" : "바로구매"}</span>
          ) : (
            <span className="order-type-badge">장바구니 주문</span>
          )}
          <h1>주문·결제</h1>
          <p>상품 금액에 부가세가 포함돼요. 주문을 접수한 뒤 계좌로 입금하거나 매장에서 결제해 주세요.</p>
        </div>

        <form onSubmit={handleOrderSubmit} className="checkout-layout" noValidate aria-busy={loading}
          onChangeCapture={event => {
            if (invalidField && (event.target.id === invalidField || invalidField.startsWith("checkout-agree-"))) {
              setInvalidField("");
              setErrorMsg("");
            }
          }}>
          {/* 1. 왼쪽: 주문 정보 및 배송지 입력 폼 */}
          <fieldset className="checkout-left-section" disabled={loading} aria-label="주문 정보">
            <div id="checkout-business" tabIndex={-1}
              className={mayOrder(activeBusinessCheck?.gate) ? "dk-verified" : "dk-first-order"}>
              <BusinessOrderVerification
                key={verificationUserId || "guest"}
                userId={verificationUserId}
                gate={activeBusinessCheck?.gate}
                loading={!activeBusinessCheck || activeBusinessCheck.loading}
                failed={activeBusinessCheck?.failed}
                onRefresh={refreshBusinessCheck}
                customerLoginRequired={activeBusinessCheck?.customerLoginRequired}
                operator={Boolean(user?.inquiryOperator)}
                onSignIn={openLoginModal}
              />
              {activeBusinessCheck && !activeBusinessCheck.loading && !mayOrder(activeBusinessCheck.gate) &&
                !isReorder && !uncertainOrder && !isOrderSuccess && !getPendingAttempt(sessionStorage, user?.id) && (
                  <button type="button" className="checkout-text-action" disabled={!checkoutItems.length || loading} onClick={requestItemQuote}>
                    등록증이 준비되지 않았다면 선택한 자재로 견적 먼저 받기 →
                  </button>
                )}
            </div>
            
            <section className="checkout-card checkout-order-items" aria-labelledby="checkout-items-title">
              <div className="checkout-section-heading">
                <h3 id="checkout-items-title">주문 자재 · {checkoutItems.length}종</h3>
                {(!isDirectOrder || isReorder) && <button type="button" className="checkout-text-action" onClick={reselect} disabled={loading}>{isReorder ? "다시 선택" : "수정"}</button>}
              </div>
              <ul className="checkout-item-list">
                {checkoutItems.map((item, index) => {
                  const qty = Math.max(1, parseInt(item.quantity) || 1);
                  const price = getItemUnitPrice(item, qty);
                  return <li className="checkout-item-row" key={item.id || item.product_id || index}>
                    <img src={getProductImageUrl(item)} alt="" loading="lazy" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = "/images/no-image.svg"; }} />
                    <div className="checkout-item-identity">
                      <span>{item.brand} {item.category ? `· ${item.category}` : ""}</span>
                      <strong>{formatFlooringProductName(item) || item.name}</strong>
                      {item.code && <small>{item.code}{item.spec ? ` · ${item.spec}` : ""}</small>}
                      <small>{qty.toLocaleString()}{item.category === "데코타일" ? "박스" : getItemDisplayUnit(item)} · 단가 {price.toLocaleString()}원</small>
                    </div>
                    <strong className="checkout-item-total">{(price * qty).toLocaleString()}원</strong>
                  </li>;
                })}
              </ul>
              <div className="checkout-items-total"><span>상품 합계 (부가세 포함)</span><strong>{calculateTotal().toLocaleString()}원</strong></div>
            </section>

            {/* [단계 2] 부자재 추천 영역 */}
            {(() => {
              const hasDeco = checkoutItems.some(item => item.category === "데코타일");
              const hasJangpan = checkoutItems.some(item => item.category === "장판");
              const hasWallpaper = checkoutItems.some(item => item.category === "벽지");
              const hasCarpet = checkoutItems.some(item => item.category === "카페트타일");
              const hasMaru = checkoutItems.some(item => item.category === "마루");

              // 마루만 있는 경우에는 부자재 추천 확인 단계를 표시하지 않고 건너뜀
              const onlyMaru = hasMaru && !hasDeco && !hasJangpan && !hasWallpaper && !hasCarpet;
              const hasRecommendation = hasDeco || hasJangpan || hasCarpet;

              if (HIDE_SUB_MATERIALS || !hasRecommendation || onlyMaru) return null;

              const accessoriesToDisplay = showAllAccessories ? allAccessories : recommendedAccessories;

              if (accessoriesToDisplay.length === 0) return null;

              return (
                <div className="accessory-recommendation-card">
                  <h3>필요한 부자재 (선택)</h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>
                    시공에 필요한 부자재를 함께 확인하고 주문에 바로 추가해 보세요.
                  </p>

                  <div className="accessory-recommend-list" style={{ display: 'grid', gap: '16px', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', marginBottom: '20px' }}>
                    {accessoriesToDisplay.map(matched => {
                      const inCart = checkoutItems.some(ci => ci.id === matched.id || ci.product_id === matched.id);
                      const currentQtyInOrder = checkoutItems.find(ci => ci.id === matched.id || ci.product_id === matched.id)?.quantity;
                      const qty = currentQtyInOrder !== undefined ? currentQtyInOrder : (accessoryQuantities[matched.id] || 1);

                      return (
                        <div key={matched.id} className="accessory-item-card" style={{ display: 'flex', flexDirection: 'column', padding: '16px', border: '1px solid #E6E2D8', borderRadius: 'var(--radius-md)', backgroundColor: '#FAF8F2', position: 'relative' }}>
                          {inCart && (
                            <span style={{ position: 'absolute', top: '10px', right: '10px', fontSize: '11px', fontWeight: 'bold', color: 'var(--accent-showroom-green)', backgroundColor: '#eef8f2', padding: '2px 6px', borderRadius: '4px' }}>
                              추가됨
                            </span>
                          )}
                          <div className="accessory-thumb-box" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '140px', backgroundColor: '#fff', borderRadius: '4px', marginBottom: '12px', overflow: 'hidden' }}>
                            <ImagePlaceholder text="이미지 준비중" subtext="" />
                          </div>
                          <strong className="accessory-item-name" style={{ fontSize: '14.5px', marginBottom: '4px' }}>{matched.name}</strong>
                          <span className="accessory-item-price" style={{ fontSize: '13.5px', color: 'var(--text-light-gray)', marginBottom: '12px' }}>
                            {getItemUnitPrice(matched, qty).toLocaleString()}원 / {matched.unit || "개"}
                          </span>

                          <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {/* 수량 조절 버튼 */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 8px', border: '1px solid #E6E2D8', borderRadius: '4px', background: '#fff' }}>
                              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>수량</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button 
                                  type="button"
                                  onClick={() => handleUpdateAccessoryQty(matched.id, qty - 1, inCart)}
                                  style={{ width: '24px', height: '24px', border: '1px solid #E6E2D8', background: '#fff', borderRadius: '3px', cursor: 'pointer', fontWeight: 'bold' }}
                                >
                                  -
                                </button>
                                <span style={{ minWidth: '20px', textAlign: 'center', fontSize: '13px', fontWeight: '700' }}>{qty}</span>
                                <button 
                                  type="button"
                                  onClick={() => handleUpdateAccessoryQty(matched.id, qty + 1, inCart)}
                                  style={{ width: '24px', height: '24px', border: '1px solid #E6E2D8', background: '#fff', borderRadius: '3px', cursor: 'pointer', fontWeight: 'bold' }}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            {/* 추가/제거 버튼 */}
                            <button 
                              type="button"
                              className={`btn-add-accessory-db ${inCart ? 'added' : ''}`}
                              onClick={() => handleToggleAccessory(matched, qty, inCart)}
                              style={{
                                width: '100%',
                                padding: '10px',
                                fontSize: '13px',
                                fontWeight: '700',
                                border: '1px solid',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                backgroundColor: inCart ? '#fff' : 'var(--point-orange)',
                                borderColor: inCart ? '#d2c9b6' : 'var(--point-orange)',
                                color: inCart ? '#555' : '#fff',
                                transition: 'all 0.2s ease'
                              }}
                            >
                              {inCart ? "제거하기" : "추가하기"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 전체 부자재 보기 토글 */}
                  <div style={{ textAlign: 'center', marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={() => setShowAllAccessories(!showAllAccessories)}
                      style={{
                        padding: '8px 16px',
                        fontSize: '13px',
                        fontWeight: '600',
                        border: '1px solid #E6E2D8',
                        borderRadius: '20px',
                        background: '#FAF8F2',
                        color: '#555',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      {showAllAccessories ? "추천 부자재만 보기" : "전체 부자재 보기"}
                    </button>
                  </div>
                </div>
              );
            })()}

            <section className="checkout-card checkout-shipping-select" aria-labelledby="checkout-shipping-heading">
              <h3 id="checkout-shipping-heading">수령 방법</h3>
              <div className="checkout-shipping-options" role="radiogroup" aria-label="수령 방법">
                {deliveryChoices.map(option => {
                  const quote = getShippingQuote(checkoutItems, option.value);
                  return <label key={option.value} className={`checkout-shipping-option ${preferredDeliveryMethod === option.value ? "active" : ""}`}>
                    <input type="radio" name="delivery_method_select" checked={preferredDeliveryMethod === option.value} onChange={() => setDeliveryMethod(option.value)} value={option.value} />
                    <div><strong>{option.label}</strong><small>{option.note}</small></div>
                    <span>{option.value === "auto" ? (quote.hasFreeShipping ? "배송지 확인" : "착불") : option.value === "pickup" ? "0원" : "착불"}</span>
                  </label>;
                })}
              </div>
              {preferredDeliveryMethod === "auto" && <p className="checkout-inline-help">{DELIVERY_NOTE}</p>}
              {pickup && <p className="checkout-inline-help">수령 장소는 {OFFICE_ADDRESS}입니다. 방문 전에 <a href={"tel:" + OFFICE_PHONE}>{OFFICE_PHONE}</a>로 준비 여부를 확인해 주세요.</p>}
              {shippingQuote.hasCod && <p className="checkout-inline-help">착불 운임은 수령할 때 별도로 결제합니다.</p>}
              {/* 대신화물 수령지 선택 패널 */}
              {isFreightDelivery && (
                <div className="freight-branch-selector-box">
                  <label>{freightCarrierLabel} 수령 지점 지정 <span className="opt">(선택)</span></label>
                  <p className="delivery-status-note">적용 브랜드: {freightGroups.map(group => group.brandLabel).join(" · ")}</p>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input 
                      type="text" 
                    placeholder="희망 수령 지점명 (선택)" aria-label={freightCarrierLabel + " 수령 지점명"}
                      value={selectedFreightBranch.name}
                      onChange={(e) => updateSelectedFreightBranch({ name: e.target.value, address: "", phone: "" })}
                      style={{ flex: 1, height: '42px', padding: '0 12px', fontSize: '13.5px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', outline: 'none' }}
                    />
                    {!isKyungdongDelivery ? (<button
                      type="button" 
                      className="btn-select-branch-trigger"
                      onClick={() => setShowBranchModal(true)}
                      style={{ height: '42px', padding: '0 16px' }}
                    >
                      주변 지점 확인
                    </button>) : (<a className="btn-select-branch-trigger" href="https://kdexp.com/" target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", padding: "0 12px", minHeight: "42px", textDecoration: "none" }}>경동 영업소 조회</a>)}
                  </div>
                  
                  {selectedFreightBranch.name ? (
                    <div className="freight-branch-inputs">
                      <div className="form-group-checkout" style={{ gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-light)' }}>지점 주소</span>
                        <input 
                          type="text" 
                          value={selectedFreightBranch.address} aria-label="지점 주소"
                          onChange={(e) => updateSelectedFreightBranch({ ...selectedFreightBranch, address: e.target.value })}
                        />
                      </div>
                      <div className="form-group-checkout" style={{ gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-light)' }}>지점 연락처</span>
                        <input 
                          type="text" 
                          value={selectedFreightBranch.phone} aria-label="지점 연락처"
                          onChange={(e) => updateSelectedFreightBranch({ ...selectedFreightBranch, phone: e.target.value })}
                        />
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-light)', lineHeight: '1.4' }}>
                      지점을 입력하지 않아도 주문 가능합니다. 주문 확인 후 수령 가능한 {freightCarrierLabel} 지점을 안내드립니다.
                    </p>
                  )}
                </div>
              )}
            </section>

            <section className="checkout-card checkout-receiver" aria-labelledby="checkout-receiver-heading">
              <div className="dk-receiver-head">
                <h3 id="checkout-receiver-heading">{pickup ? "수령인 정보" : "받는 사람·배송지"}</h3>
                {!pickup && !user?.inquiryOperator && <RecentDeliveries key={user.id} onChoose={chooseDelivery} />}
              </div>
              <div className="checkout-form-grid">
                <div className="form-group-checkout">
                  <label htmlFor="customer_name">이름 <span className="req">*</span></label>
                  <input id="customer_name" {...fieldProps("customer_name")} type="text" autoComplete="name" value={customer.name} onChange={e => setCustomer(prev => ({ ...prev, name:e.target.value }))} required placeholder="받는 사람 / 주문자명" />
                  {fieldHelp("customer_name")}
                </div>
                <div className="form-group-checkout">
                  <label htmlFor="customer_phone">연락처 <span className="req">*</span></label>
                  <input id="customer_phone" {...fieldProps("customer_phone")} type="tel" inputMode="tel" autoComplete="tel" value={customer.phone} onChange={e => setCustomer(prev => ({ ...prev, phone:e.target.value }))} required placeholder="010-0000-0000" />
                  {fieldHelp("customer_phone")}
                </div>
                {pickup ? <div className="checkout-pickup-address full-width"><strong>수령 장소</strong><span>{OFFICE_ADDRESS}</span><small>별도의 배송지 입력은 필요하지 않아요.</small></div> : <>
                  <div className="form-group-checkout full-width">
                    <label htmlFor="customer_address">배송주소 <span className="req">*</span></label>
                    <div className="checkout-address-search-row">
                      <input id="customer_address" {...fieldProps("customer_address")} type="text" autoComplete="address-line1" value={customer.address} onChange={e => { setAddressNotice(""); setCustomer(prev => ({...prev, address:e.target.value})); }} required placeholder="주소 검색 또는 직접 입력" />
                      <button type="button" className="btn-checkout-address-search" onClick={handleAddressSearch}>주소 검색</button>
                    </div>
                  {fieldHelp("customer_address")}
                    {addressNotice && <small role="status">{addressNotice}</small>}
                  </div>
                  <div className="form-group-checkout full-width">
                    <label htmlFor="customer_address_detail">상세주소 (선택)</label>
                    <input id="customer_address_detail" type="text" autoComplete="address-line2" value={customer.address_detail} onChange={e => setCustomer(prev => ({...prev, address_detail:e.target.value}))} placeholder="동·호수, 층수 등" />
                  </div>
                </>}
              </div>
              <details className="checkout-extra-fields" open={extraFieldsOpen || undefined} onToggle={e => setExtraFieldsOpen(e.currentTarget.open)}>
                <summary>업체명·이메일·희망일·요청사항 (선택)</summary>
                <div className="checkout-form-grid">
                  <div className="form-group-checkout">
                    <label htmlFor="customer_company">업체명</label>
                    <input id="customer_company" type="text" autoComplete="organization" value={customer.company_name} onChange={e => setCustomer(prev => ({...prev, company_name:e.target.value}))} placeholder="업체명 또는 상호" />
                  </div>
                  <div className="form-group-checkout">
                    <label htmlFor="customer_email">주문 확인 이메일</label>
                    <input id="customer_email" {...fieldProps("customer_email")} type="email" autoComplete="email" value={customer.email || ""} onChange={e => setCustomer(prev => ({...prev, email:e.target.value}))} placeholder="이메일 주소" />
                  {fieldHelp("customer_email")}
                  </div>
                  <div className="form-group-checkout-datetime">
                    <div className="datetime-field">
                      <label htmlFor="customer_delivery_date">{pickup ? "희망 수령일" : "희망 배송일"}</label>
                      <input id="customer_delivery_date" {...fieldProps("customer_delivery_date")} type="date" min={clock.date} value={customer.delivery_date} onChange={e => setCustomer(prev => ({ ...prev, delivery_date:e.target.value, delivery_time:e.target.value ? prev.delivery_time : "" }))} />
                  {fieldHelp("customer_delivery_date")}
                    </div>
                    <div className="datetime-field">
                      <label htmlFor="customer_delivery_time">희망 시간</label>
                      <select id="customer_delivery_time" {...fieldProps("customer_delivery_time")} value={customer.delivery_time || ""} onChange={e => setCustomer(prev => ({...prev, delivery_time:e.target.value}))} disabled={!customer.delivery_date}>
                        <option value="">시간 미정</option>
                        {DELIVERY_TIME_OPTIONS.map(time => <option key={time} value={time} disabled={customer.delivery_date === clock.date && time <= clock.time}>{time}</option>)}
                      </select>
                  {fieldHelp("customer_delivery_time")}
                    </div>
                  </div>
                  {!pickup && <div className="checkout-site-select full-width">
                    <label htmlFor="checkout-elevator">엘리베이터</label><select id="checkout-elevator" value={hasElevator} onChange={e => setHasElevator(e.target.value)}><option value="">미정</option><option value="yes">있음</option><option value="no">없음</option></select>
                    <label htmlFor="checkout-carry">양중·계단운반</label><select id="checkout-carry" value={needCarry} onChange={e => setNeedCarry(e.target.value)}><option value="">미정</option><option value="no">불필요(1층 하차)</option><option value="yes">필요(운임 협의)</option></select>
                  </div>}
                  <div className="form-group-checkout full-width">
                    <label htmlFor="customer_memo">요청사항</label>
                    <textarea id="customer_memo" rows={3} value={customer.memo} onChange={e => setCustomer(prev => ({...prev, memo:e.target.value}))} placeholder="배송이나 수령 시 참고할 사항" />
                  </div>
                </div>
              </details>
            </section>

            {/* [단계 5] 결제 방식 선택 */}
            <div className="checkout-card">
              <h3>결제 방식</h3>
              <div className="payment-method-selector">
                <label className={`payment-option ${(paymentMethod === "계좌이체" || paymentMethod === "bank_transfer") ? "active" : ""}`}>
                  <input
                    type="radio"
                    name="payment_method"
                    value="계좌이체"
                    checked={paymentMethod === "계좌이체" || paymentMethod === "bank_transfer"}
                    onChange={() => setPaymentMethod("계좌이체")}
                  />
                  <div className="payment-option-desc">
                    <strong>계좌이체</strong>
                    <span>접수 화면과 주문내역에서 계좌와 입금액을 복사할 수 있어요.</span>
                  </div>
                </label>

                <label className={`payment-option ${(paymentMethod === "동경바닥재 방문결제" || paymentMethod === "store_payment") ? "active" : ""}`}>
                  <input
                    type="radio"
                    name="payment_method"
                    value="동경바닥재 방문결제"
                    checked={paymentMethod === "동경바닥재 방문결제" || paymentMethod === "store_payment"}
                    onChange={() => { setInvoiceRequested(false); setPaymentMethod("동경바닥재 방문결제"); }}
                  />
                  <div className="payment-option-desc">
                    <strong>동경바닥재 방문결제</strong>
                    <span>하남 매장에서 결제해 주세요.</span>
                  </div>
                </label>
              </div>
              {bankTransfer && (
                <div className="checkout-bank-extra">
                <div className="form-group-checkout">
                  <label htmlFor="checkout-payer-name">입금자명 (주문자와 다를 경우)</label>
                  <input id="checkout-payer-name" type="text" maxLength={100} value={payerName} onChange={e => setPayerName(e.target.value)} placeholder={customer.name || "실제 입금자명"} />
                </div>
                <label style={{display:"flex",alignItems:"center",gap:10,padding:"10px 0 0",cursor:"pointer"}}>
                  <input type="checkbox" checked={invoiceRequested} onChange={e => setInvoiceRequested(e.target.checked)}
                    style={{width:20,height:20,accentColor:"#176448"}} />
                  세금계산서 발행 요청
                </label>
                </div>
              )}
            </div>
          </fieldset>

          {/* 2. 오른쪽: 최종 결제 금액 요약 및 주문하기 버튼 */}
          <div className="checkout-right-section">
            <div className="summary-sticky-card">
              <h3>결제 금액 확인</h3>

              <div className="summary-detail-rows">
                <div className="summary-detail-row">
                  <span>자재 수량</span>
                  <span className="summary-val-highlight">
                    {materialPyeongSum > 0 && materialPyeongSum === materialQuantitySum ? `${materialPyeongSum.toLocaleString()}박스` : `${materialQuantitySum.toLocaleString()}개`}
                  </span>
                </div>
                <div className="summary-detail-row">
                  <span>자재 금액</span>
                  <span>{materialTotalAmount.toLocaleString()}원</span>
                </div>

                {accessoryItems.length > 0 && (
                  <>
                    <div className="summary-detail-row accessory-sub-row" style={{ paddingTop: '8px', borderTop: '1px dashed #e2ded5' }}>
                      <span>부자재 수량</span>
                      <span className="summary-val-highlight">{accessoryQuantitySum.toLocaleString()}개</span>
                    </div>
                    <div className="summary-detail-row accessory-sub-row">
                      <span>부자재 금액</span>
                      <span>{accessoryTotalAmount.toLocaleString()}원</span>
                    </div>
                  </>
                )}

                <div className="summary-detail-row shipping-row" style={{ paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                  <span>배송비</span>
                  <span style={{ color: shippingQuote.feeStatus === "free" ? 'var(--success)' : 'var(--danger)', fontWeight: 'bold' }}>
                    {shippingQuote.hasFreeShipping ? "배송지 확인 후 무료 여부 안내" : shippingQuote.feeLabel}
                  </span>
                </div>
                {shippingQuote.groups.map(group => (
                  <div key={group.id} className="summary-detail-row">
                    <span>{group.brandLabel}<br /><small>{group.method === "free_shipping" ? "기본배송" : group.methodLabel}{group.decotileBoxes > 0 ? ` · 데코타일 ${group.decotileBoxes}박스` : ""}</small></span>
                    <span>{group.method === "free_shipping" ? "무료배송 조건 확인 필요" : group.feeLabel}</span>
                  </div>
                ))}
                {shippingQuote.isSplit && preferredDeliveryMethod !== "pickup" && <p className="delivery-status-note">브랜드별로 각각 출고·배송됩니다. 착불 운임도 브랜드별 배송에 따로 적용됩니다.</p>}
              </div>

              <div className="summary-total-section">
                <div className="total-row">
                  <span>최종 주문금액 (부가세 포함)</span>
                  <strong>{calculateTotal().toLocaleString()}원</strong>
                </div>
                <div aria-live="polite">
                  <div className="total-row"><span>공급가액</span><strong>{invoiceSupply.toLocaleString()}원</strong></div>
                  <div className="total-row"><span>포함된 부가세 (10%)</span><strong>{invoiceVat.toLocaleString()}원</strong></div>
                </div>
                <p className="vat-notice">
                  모든 상품 가격에 부가세 10%가 포함되어 있습니다. 세금계산서 신청 여부에 따라 금액이 달라지지 않습니다.
                  {shippingQuote.hasCod && <><br />* 착불 운임은 주문금액에 포함되지 않으며 수령 시 별도로 결제합니다.</>}
                </p>
              </div>

              <p className="checkout-next-payment">{bankTransfer ? "입금 확인 후 상품을 준비합니다. 이미 입금하셨다면 주문내역에서 처리 상태를 확인해 주세요." : "주문 접수 후 매장에서 결제합니다. 방문 전에 상품 준비 여부를 확인해 주세요."}</p>
              {errorMsg && !invalidField && <div className="checkout-error-banner" ref={errorBannerRef} tabIndex={-1} role="alert">{errorMsg}</div>}
              {uncertainOrder && <div className="checkout-uncertain" role="alert">
                <strong>이전 주문의 접수 여부 확인이 필요합니다.</strong>
                <a href="/orders" target="_blank" rel="noopener noreferrer">주문내역 확인 (새 창)</a>
                <button type="button" onClick={() => { clearPendingAttempt(sessionStorage, user?.id); setUncertainOrder(false); setErrorMsg(""); }}>주문이 없는 것을 확인했어요</button>
              </div>}

              {!mayOrder(activeBusinessCheck?.gate) && (
                <button type="button" className="dk-go-check" onClick={() => document.getElementById("checkout-business")?.focus()}>
                  주문 전 사업자 확인하기 ↑
                </button>
              )}
              <div className="checkout-agreements-box" style={{ margin: '16px 0', padding: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label className="checkout-agree-all">
                  <input type="checkbox" checked={agreeOrderTerms && agreeDeliveryPrivacy} disabled={loading} onChange={e => { setAgreeOrderTerms(e.target.checked); setAgreeDeliveryPrivacy(e.target.checked); }} />
                  필수 항목 모두 동의
                </label>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', color: '#1e293b' }}>
                  <input
                    id="checkout-agree-terms" {...fieldProps("checkout-agree-terms")}
                    type="checkbox"
                    checked={agreeOrderTerms}
                    onChange={(e) => setAgreeOrderTerms(e.target.checked)}
                    disabled={loading}
                    style={{ marginTop: '2px' }}
                  />
                  <span>
                    <strong style={{ color: '#b91c1c' }}>[필수]</strong> 구매 조건 확인 및 주문 진행 동의 (
                    <a href="/refund-policy" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', color: '#0369a1' }}>
                      환불·교환 규정
                    </a>
                    , 
                    <a href="/terms-of-service" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', color: '#0369a1', marginLeft: '4px' }}>
                      이용약관
                    </a>
                    )
                  </span>
                </label>
                  {fieldHelp("checkout-agree-terms")}
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', color: '#1e293b' }}>
                  <input
                    id="checkout-agree-privacy" {...fieldProps("checkout-agree-privacy")}
                    type="checkbox"
                    checked={agreeDeliveryPrivacy}
                    onChange={(e) => setAgreeDeliveryPrivacy(e.target.checked)}
                    disabled={loading}
                    style={{ marginTop: '2px' }}
                  />
                  <span>
                    <strong style={{ color: '#b91c1c' }}>[필수]</strong> 배송 위탁 및 개인정보 제공 동의 (
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', color: '#0369a1' }}>
                      개인정보처리방침
                    </a>
                    )
                  </span>
                </label>
                  {fieldHelp("checkout-agree-privacy")}
              </div>

              <button
                type="submit"
                className="btn-order-submit"
                disabled={loading || uncertainOrder || !checkoutItems.length || !mayOrder(activeBusinessCheck?.gate)}
              >
                {loading ? "주문 접수 중…" : `${calculateTotal().toLocaleString()}원 주문 접수`}
              </button>
              
              {remaining.length > 0 && <p className="dk-remaining-note">견적이 필요한 {remaining.length}종은 이 주문에 포함되지 않아요. 주문 접수 후 이어서 문의할 수 있어요.</p>}
              <button type="button" className="checkout-text-action checkout-quote-fallback" disabled={loading || uncertainOrder || isOrderSuccess || !checkoutItems.length || getPendingAttempt(sessionStorage, user?.id)} onClick={requestItemQuote}>{remaining.length ? "전체 자재로 무료 견적문의" : "지금 결제가 어렵다면 무료 견적문의"}</button>
              <button 
                type="button" 
                className="btn-back-to-cart"
                onClick={reselect}
                disabled={loading}
              >
                {isReorder ? "재주문 자재 다시 선택" : "장바구니로 돌아가기"}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 대신화물 주변 지점 검색 모달 */}
      {showBranchModal && (
        <div className="branch-selector-overlay" onClick={() => setShowBranchModal(false)}>
          <div className="branch-selector-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <h3>대신화물 주변 지점 확인</h3>
              <button type="button" className="btn-close-branch-modal" onClick={() => setShowBranchModal(false)}>
                &times;
              </button>
            </div>
            <div className="branch-modal-body">
              <input 
                type="text" 
                placeholder="지점명이나 지역을 입력하세요 (예: 하남, 성남)"
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
                className="branch-search-input"
                style={{ width: '100%', height: '38px', padding: '0 10px', fontSize: '13px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {getSortedBranches().filter(b => 
                  b.name.includes(branchSearch) || b.address.includes(branchSearch)
                ).map(branch => (
                  <div 
                    key={branch.name} 
                    className="branch-option-item"
                    onClick={() => {
                      setFreightBranch(branch);
                      setShowBranchModal(false);
                      setBranchSearch("");
                    }}
                    style={{ cursor: 'pointer', padding: '10px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <strong>{branch.name}</strong>
                      {branch.score > 0 && (
                        <span className="badge-nearby-branch" style={{ fontSize: '11px', color: 'var(--primary)', backgroundColor: '#f0f5ff', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                          📍 추천 지점
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-light)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span>주소: {branch.address}</span>
                      <span>연락처: {branch.phone}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {showPostcodeLayer && (
        <div className="checkout-postcode-overlay" onClick={() => setShowPostcodeLayer(false)}>
          <div className="checkout-postcode-modal" onClick={(e) => e.stopPropagation()}>
            <div className="postcode-modal-header">
              <h3>주소 검색</h3>
              <button 
                type="button" 
                className="btn-close-postcode" 
                onClick={() => setShowPostcodeLayer(false)}
                aria-label="닫기"
              >
                &times;
              </button>
            </div>
            <div ref={postcodeContainerRef} className="postcode-embed-container"></div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

