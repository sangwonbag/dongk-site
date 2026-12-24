import { vatIncluded } from "../../utils/vatIncluded.js";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { useEstimateCart } from "../../contexts/EstimateCartContext";
import { useAuth } from "../../contexts/AuthContext";
import { getCurrentUser } from "../../lib/auth";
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
  DELIVERY_PREFERENCE_STORAGE_KEY,
  SHIPPING_COD_NOTICE_TEXT
} from "../../utils/shippingUtils.js";
import { DECOTILE_NOTICE_TEXT, DECOTILE_FREE_SHIPPING_BOXES } from "../../utils/decotileUtils.js";
import { 
  isAccessoryItem, 
  isMaterialItem, 
  getItemDisplayUnit, 
  formatQuantityWithUnit,
  getItemClassificationLabel 
} from "../../utils/productClassification";
import SEO from "../../components/seo/SEO";
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from "../../config/categoryConfig";
import { isProductSoldOut } from "../../utils/soldOutUtils";
import BusinessOrderVerification from "../../components/checkout/BusinessOrderVerification";
import { mayOrder, readBusinessOrderStatus } from "../../components/checkout/businessVerification";
import "./Checkout.css";

const DELIVERY_TIME_OPTIONS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00",
  "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00"
];

export default function Checkout() {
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

  // 바로구매용 임시 품목 상태 결정
  const [checkoutItems, setCheckoutItems] = useState([]);
  const [isDirectOrder, setIsDirectOrder] = useState(false);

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
  const [freightBranch, setFreightBranch] = useState(() => {
    const saved = sessionStorage.getItem("checkout_freight_branch");
    return saved ? JSON.parse(saved) : { name: "", address: "", phone: "" };
  });
  const [kyungdongBranch, setKyungdongBranch] = useState(() => {
    try {
      const stored = sessionStorage.getItem("checkout_kyungdong_branch");
      return stored ? JSON.parse(stored) : { name: "", address: "", phone: "" };
    } catch {
      return { name: "", address: "", phone: "" };
    }
  });

  const [customAccessories, setCustomAccessories] = useState(() => {
    const saved = sessionStorage.getItem("checkout_custom_accessories");
    return saved ? JSON.parse(saved) : [];
  });
  
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [branchSearch, setBranchSearch] = useState("");

  // Sync sessionStorage whenever state changes
  useEffect(() => {
    sessionStorage.setItem(DELIVERY_PREFERENCE_STORAGE_KEY, preferredDeliveryMethod);
  }, [preferredDeliveryMethod]);

  useEffect(() => {
    sessionStorage.setItem("checkout_freight_branch", JSON.stringify(freightBranch));
  }, [freightBranch]);

  useEffect(() => {
    sessionStorage.setItem("checkout_kyungdong_branch", JSON.stringify(kyungdongBranch));
  }, [kyungdongBranch]);

  useEffect(() => {
    sessionStorage.setItem("checkout_custom_accessories", JSON.stringify(customAccessories));
  }, [customAccessories]);

  // DB 부자재 상품 실시간 검색 적재
  useEffect(() => {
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
  const defaultShippingQuote = useMemo(() => getShippingQuote(checkoutItems), [checkoutItems]);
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
      const price = parsePrice(product.price);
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

  // Helper to parse price string/number cleanly
  const parsePrice = (priceVal) => {
    if (priceVal === undefined || priceVal === null) return 0;
    if (typeof priceVal === 'number') return priceVal;
    
    const cleanStr = String(priceVal).replace(/[^0-9]/g, "");
    const parsed = parseInt(cleanStr, 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  // 1. Initialize and sync checkout items
  useEffect(() => {
    if (loading || isOrderSuccess) return;
    const pendingDirect = (location.state?.buyNowItem || location.state?.directOrderItem) 
      ? (location.state.buyNowItem || location.state.directOrderItem)
      : getPendingDirectOrder();
    let targetItems = [];
    let isDirect = false;

    if (location.state?.purchaseMode === "buyNow" || location.state?.isDirect || pendingDirect) {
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
      alert("주문할 대상 상품이 없거나 선택한 상품(부자재)이 판매 중단되었습니다.");
      navigate("/cart");
      return;
    }

    // 가격 확인 필요 상품 검사 및 차단
    const hasUnpriced = targetItems.some(item => {
      const price = parsePrice(item.price || item.unit_price);
      return price <= 0;
    });

    if (hasUnpriced) {
      alert("장바구니에 가격 확인이 필요한 자재가 포함되어 있어 주문 진행이 불가합니다.\n해당 상품을 제외하시거나 견적 요청을 진행해 주세요.");
      navigate("/cart");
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
  }, [globalCartItems, navigate, openLoginModal, location.state, getPendingDirectOrder, isOrderSuccess, loading, user, authLoading]);

  // 2. Auto-populate customer info only once when user loaded to prevent reset on cart updates
  const hasPopulatedCustomer = useRef(false);
  useEffect(() => {
    if (user && !hasPopulatedCustomer.current && !loading && !isOrderSuccess) {
      setCustomer({
        name: user.name || "",
        company_name: user.company_name || "",
        phone: user.phone || "",
        email: user.email || "",
        address: user.address || "",
        address_detail: user.address_detail || "",
        delivery_date: "",
        delivery_time: "",
        memo: "",
      });
      hasPopulatedCustomer.current = true;
    }
  }, [user, loading, isOrderSuccess]);

  const [showPostcodeLayer, setShowPostcodeLayer] = useState(false);
  const postcodeContainerRef = useRef(null);

  const handleAddressSearch = () => {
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
          alert("주소검색 서비스를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.");
        }
      };
      script.onerror = () => {
        alert("주소검색 서비스를 불러오는 중 오류가 발생했습니다.");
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

        setTimeout(() => {
          document.getElementById("customer_address_detail")?.focus();
        }, 50);
      },
      width: "100%",
      height: "100%",
    }).embed(postcodeContainerRef.current);
  }, [showPostcodeLayer]);

  // 총액 자동 계산
  const getItemUnitPrice = (item, qty) => {
    const basePrice = parsePrice(item.price || item.unit_price);
    const brand = item.brand || "";
    const name = item.name || "";
    const line = item.line || "";
    const spec = item.spec || (item.specs && item.specs.size) || "";
    const isSeoulCozyNarrow = brand === '서울' && (line.includes('소폭') || name.includes('소폭') || spec.includes('53'));
    if (isSeoulCozyNarrow && qty >= 10) {
      return vatIncluded(73000);
    }
    return vatIncluded(basePrice);
  };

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

  const invoiceVat = Math.round(calculateTotal() / 11);
  const invoiceGross = calculateTotal();
  const totalTypesCount = checkoutItems.length;

  // Keep verification bound to the active account, not a previous login.
  const verificationUserId = user?.id;
  const verificationSequence = useRef(0);
  const [businessCheck, setBusinessCheck] = useState(null);
  async function refreshBusinessCheck() {
    if (!verificationUserId) return;
    const seq = ++verificationSequence.current;
    setBusinessCheck({ userId: verificationUserId, loading: true });
    try {
      const gate = await readBusinessOrderStatus();
      if (seq === verificationSequence.current) setBusinessCheck({ userId: verificationUserId, gate });
    } catch {
      if (seq === verificationSequence.current) setBusinessCheck({ userId: verificationUserId, failed: true });
    }
  }
  useEffect(() => {
    if (verificationUserId) void refreshBusinessCheck();
    return () => { verificationSequence.current += 1; };
  }, [verificationUserId]);
  const activeBusinessCheck = businessCheck?.userId === verificationUserId ? businessCheck : null;

  // 주문 실행
  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    if (loading || isSubmittingRef.current || isOrderSuccess) {
      console.warn("[Checkout] 이미 주문 처리 중이거나 완료된 주문입니다. 중복 요청을 방지합니다.");
      return;
    }

    const activeLock = sessionStorage.getItem("order_submitting_lock");
    if (activeLock && Date.now() - parseInt(activeLock, 10) < 6000) {
      console.warn("[Checkout] 최근 6초 이내에 제출된 주문이 있어 중복 생성을 차단합니다.");
      return;
    }

    setErrorMsg("");

    // 로그인 여부 검사
    if (!user) {
      openLoginModal();
      return;
    }

    if (!mayOrder(activeBusinessCheck?.gate)) {
      setErrorMsg("사업자등록증 제출 상태를 확인한 뒤 주문해 주세요.");
      return;
    }

    // 품절 자재 검사
    const soldOutItems = checkoutItems.filter(isProductSoldOut);
    if (soldOutItems.length > 0) {
      const names = soldOutItems.map(i => i.name || i.product_name).join(', ');
      setErrorMsg(`현재 공급사 사정으로 일시 품절된 자재가 포함되어 있어 주문을 완료할 수 없습니다: [${names}]`);
      alert(`현재 공급사 사정으로 일시 품절된 자재가 포함되어 있어 주문을 완료할 수 없습니다.\n[품절 자재: ${names}]\n해당 상품을 장바구니에서 제외해 주시거나 고객센터로 문의해 주세요.`);
      return;
    }

    // 약관 및 개인정보 동의 검사
    if (!agreeOrderTerms) {
      setErrorMsg("구매조건 확인 및 환불·교환 정책에 동의해주세요.");
      return;
    }
    if (!agreeDeliveryPrivacy) {
      setErrorMsg("배송 정보 제공 및 개인정보 처리 위탁에 동의해주세요.");
      return;
    }

    // 필수값 검사
    if (!customer.name.trim()) {
      setErrorMsg("받는 사람 이름을 입력해주세요.");
      return;
    }
    if (!customer.phone.trim()) {
      setErrorMsg("연락처를 입력해주세요.");
      return;
    }
    if (!customer.address.trim()) {
      setErrorMsg("배송주소를 입력해주세요.");
      return;
    }

    // 희망배송일 지정 시 시간 선택 필수 검사
    if (customer.delivery_date && !customer.delivery_time) {
      setErrorMsg("희망 배송 시간을 선택해주세요.");
      return;
    }

    // 연락처 형식 검사 (최소 10자리 숫자 이상)
    const digitsOnly = customer.phone.replace(/[^0-9]/g, "");
    if (digitsOnly.length < 10) {
      setErrorMsg("연락처는 최소 10자리 이상의 숫자로 입력해 주세요.");
      return;
    }

    // 이메일 유효성 검사 (입력된 경우에만 진행)
    if (customer.email && customer.email.trim() !== "") {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(customer.email.trim())) {
        setErrorMsg("올바른 이메일 형식을 입력해 주세요.");
        return;
      }
    }

    // 가격 미정 상품 재검사
    const hasUnpriced = checkoutItems.some(item => {
      const price = parsePrice(item.price || item.unit_price);
      return price <= 0;
    });

    if (hasUnpriced) {
      setErrorMsg("가격 확인이 필요한 자재가 포함되어 있어 주문 진행이 불가합니다.");
      return;
    }

    // Re-evaluate the actual order immediately before submission, including restored sessions.
    const orderShippingFields = getShippingOrderFields(checkoutItems, preferredDeliveryMethod);

    isSubmittingRef.current = true;
    sessionStorage.setItem("order_submitting_lock", Date.now().toString());
    setLoading(true);

    // 15초 안전 워치독 타이머 (네트워크 지연이나 예외 시 로딩 상태 자동 해제)
    const watchdogTimer = setTimeout(() => {
      if (isSubmittingRef.current) {
        console.warn("[Checkout] 주문 응답 15초 워치독 동작 - 로딩 해제");
        isSubmittingRef.current = false;
        setLoading(false);
        setErrorMsg("주문 처리 시간이 지연되고 있습니다. 네트워크 상태를 확인하시거나 고객센터(010-8227-9055)로 확인해 주세요.");
      }
    }, 15000);

    try {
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
      const finalMemo = `${invoiceNote}${siteInfo}\n[요청사항] ${customer.memo || "없음"}${customAccText}`;

      // Assemble customer payload
      const orderPayloadCustomer = {
        ...customer,
        memo: finalMemo,
        
        // Every brand keeps its own shipment and fee decision.
        shipping_preference: preferredDeliveryMethod,
        ...orderShippingFields,
        shipping_address: `${customer.address} ${customer.address_detail || ""}`.trim(),
        
        // Freight branch details
        freight_branch_name: isFreightDelivery ? (selectedFreightBranch.name || null) : null,
        freight_branch_address: isFreightDelivery ? (selectedFreightBranch.address || null) : null,
        freight_branch_phone: isFreightDelivery ? (selectedFreightBranch.phone || null) : null,

        // Accessory flags
        accessory_recommendation_shown: accShown,
        accessory_recommendation_skipped: accSkipped
      };

      // 주문 생성 API 호출 (DB orders + order_items 삽입)
      const orderData = await createOrder({
        cartItems: checkoutItems.map(item => ({ ...item, price: getItemUnitPrice(item, Math.max(1, parseInt(item.quantity) || 1)) })),
        customer: orderPayloadCustomer,
        paymentMethod
      });

      clearTimeout(watchdogTimer);
      setIsOrderSuccess(true);

      // 장바구니 및 바로구매 임시 정보 초기화
      removePendingDirectOrder();
      try {
        localStorage.removeItem('buyNowItem');
        sessionStorage.removeItem('buyNowItem');
      } catch (e) {
        console.error('Failed to remove buyNowItem', e);
      }

      if (!isDirectOrder) {
        await clearCart({ clearAll: true });
      }

      // Clear session storage values
      sessionStorage.removeItem(DELIVERY_PREFERENCE_STORAGE_KEY);
      sessionStorage.removeItem("checkout_delivery_method");
      sessionStorage.removeItem("checkout_freight_branch");
      sessionStorage.removeItem("checkout_kyungdong_branch");
      sessionStorage.removeItem("checkout_custom_accessories");

      // 주문 완료 정보 localStorage 및 sessionStorage 백업 (새로고침/직접접근 대비)
      try {
        localStorage.setItem("last_completed_order", JSON.stringify(orderData));
        sessionStorage.setItem("last_completed_order", JSON.stringify(orderData));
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
      navigate("/order-complete", { state: { order: orderData }, replace: true });
    } catch (err) {
      clearTimeout(watchdogTimer);
      console.error("[Checkout Error]", err);
      setErrorMsg(err.message || "주문 처리 중 에러가 발생했습니다. 다시 시도해 주세요.");
      alert(`주문 실패: ${err.message || "서버 오류"}`);
    } finally {
      clearTimeout(watchdogTimer);
      sessionStorage.removeItem("order_submitting_lock");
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

  // Prevent visitor checkout pages from rendering cart pricing while logged out.
  // This is presentation only: the database must also enforce server-side price access.
  if (!authLoading && !user?.isLoggedIn) {
    return (
      <MainLayout>
        <SEO title="주문결제 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/checkout" />
        <div className="checkout-page-container" style={{ padding: "70px 20px", textAlign: "center" }}>
          <h1>주문 진행을 위해 로그인해 주세요</h1>
          <p style={{ margin: "16px 0 24px" }}>상품 및 결제 금액은 로그인 후 확인할 수 있습니다. 별도 견적문의도 가능합니다.</p>
          <button type="button" onClick={openLoginModal} className="btn-primary">로그인</button>
          <button type="button" onClick={() => navigate("/estimate")} className="btn-secondary" style={{ marginLeft: "12px" }}>견적문의</button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <SEO title="주문결제 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/checkout" />
      <div className="checkout-page-container">
        {/* 주문서 헤더 */}
        <div className="checkout-header">
          {isDirectOrder ? (
            <span className="order-type-badge direct-buy">⚡ 바로구매 주문</span>
          ) : (
            <span className="order-type-badge">📦 장바구니 주문</span>
          )}
          <h1>주문서 작성</h1>
          <p>배송 정보와 요청사항을 확인한 뒤 주문을 접수해주세요.</p>
        </div>

        <form onSubmit={handleOrderSubmit} className="checkout-layout" noValidate>
          {/* 1. 왼쪽: 주문 정보 및 배송지 입력 폼 */}
          <div className="checkout-left-section">
            
            {/* [단계 1] 주문 상품 확인 (ERP 스타일 결제 금액 확인 표) */}
            <div className="checkout-card erp-checkout-card">
              <div className="checkout-card-header-flex">
                <h3>1. 주문 상품 확인</h3>
                <span className="order-items-summary-badge">
                  총 {checkoutItems.length}종 (자재 {materialItems.length}종 / 부자재 {accessoryItems.length}종)
                </span>
              </div>

              <div className="erp-order-table-container">
                {/* 자재 품목 테이블 */}
                {materialItems.length > 0 && (
                  <div className="erp-category-group">
                    <div className="erp-group-header material-header">
                      <span className="group-title-badge badge-material">자재</span>
                      <span className="group-summary-info">
                        총 {materialItems.length}개 품목 · {materialPyeongSum > 0 ? `${materialPyeongSum}평` : `${materialQuantitySum}개`}
                      </span>
                    </div>

                    <div className="erp-table-wrapper">
                      <table className="erp-order-table">
                        <thead>
                          <tr>
                            <th className="col-type">구분</th>
                            <th className="col-name">상품명</th>
                            <th className="col-qty text-right">수량</th>
                            <th className="col-unit text-center">단위</th>
                            <th className="col-price text-right">단가</th>
                            <th className="col-total text-right">금액</th>
                          </tr>
                        </thead>
                        <tbody>
                          {materialItems.map((item) => {
                            const qty = Math.max(1, parseInt(item.quantity) || 1);
                            const price = getItemUnitPrice(item, qty);
                            const hasPrice = price > 0;
                            const unitStr = getItemDisplayUnit(item);

                            return (
                              <tr key={item.id || item.product_id}>
                                <td className="col-type">
                                  <span className="item-class-tag tag-material">자재</span>
                                </td>
                                <td className="col-name">
                                  <div className="erp-item-name-box">
                                    {item.brand && <span className="erp-item-brand">{item.brand}</span>}
                                    <strong className="erp-item-title">{formatFlooringProductName(item)}</strong>
                                    {(item.code || item.spec) && (
                                      <span className="erp-item-sub">
                                        {item.code ? `코드: ${item.code}` : ''} {item.spec ? `| 규격: ${item.spec}` : ''}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="col-qty text-right font-bold highlight-qty">
                                  {qty.toLocaleString()}
                                </td>
                                <td className="col-unit text-center text-muted">
                                  {unitStr}
                                </td>
                                <td className="col-price text-right text-muted">
                                  {hasPrice ? `${price.toLocaleString()}원` : "가격문의"}
                                </td>
                                <td className="col-total text-right font-bold">
                                  {hasPrice ? `${(price * qty).toLocaleString()}원` : "상담 필요"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="erp-subtotal-row material-subtotal-row">
                            <td colSpan="2" className="text-left font-bold erp-subtotal-label">자재 소계 ({materialItems.length}종)</td>
                            <td className="col-qty text-right font-bold highlight-qty">{materialPyeongSum > 0 ? materialPyeongSum.toLocaleString() : materialQuantitySum.toLocaleString()}</td>
                            <td className="col-unit text-center font-bold">{materialPyeongSum > 0 ? "평" : "개"}</td>
                            <td className="col-price"></td>
                            <td className="col-total text-right font-bold erp-subtotal-amount">{materialTotalAmount.toLocaleString()}원</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}

                {/* 부자재 품목 테이블 */}
                {accessoryItems.length > 0 && (
                  <div className="erp-category-group accessory-group" style={{ marginTop: materialItems.length > 0 ? '20px' : '0' }}>
                    <div className="erp-group-header accessory-header">
                      <span className="group-title-badge badge-accessory">부자재</span>
                      <span className="group-summary-info">
                        총 {accessoryItems.length}개 품목 · {accessoryQuantitySum}개
                      </span>
                    </div>

                    <div className="erp-table-wrapper">
                      <table className="erp-order-table">
                        <thead>
                          <tr>
                            <th className="col-type">구분</th>
                            <th className="col-name">상품명</th>
                            <th className="col-qty text-right">수량</th>
                            <th className="col-unit text-center">단위</th>
                            <th className="col-price text-right">단가</th>
                            <th className="col-total text-right">금액</th>
                          </tr>
                        </thead>
                        <tbody>
                          {accessoryItems.map((item) => {
                            const qty = Math.max(1, parseInt(item.quantity) || 1);
                            const price = getItemUnitPrice(item, qty);
                            const hasPrice = price > 0;
                            const unitStr = getItemDisplayUnit(item);

                            return (
                              <tr key={item.id || item.product_id}>
                                <td className="col-type">
                                  <span className="item-class-tag tag-accessory">부자재</span>
                                </td>
                                <td className="col-name">
                                  <div className="erp-item-name-box">
                                    <strong className="erp-item-title">{item.name || item.product_name}</strong>
                                  </div>
                                </td>
                                <td className="col-qty text-right font-bold highlight-qty">
                                  {qty.toLocaleString()}
                                </td>
                                <td className="col-unit text-center text-muted">
                                  {unitStr}
                                </td>
                                <td className="col-price text-right text-muted">
                                  {hasPrice ? `${price.toLocaleString()}원` : "가격문의"}
                                </td>
                                <td className="col-total text-right font-bold">
                                  {hasPrice ? `${(price * qty).toLocaleString()}원` : "상담 필요"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="erp-subtotal-row accessory-subtotal-row">
                            <td colSpan="2" className="text-left font-bold erp-subtotal-label">부자재 소계 ({accessoryItems.length}종)</td>
                            <td className="col-qty text-right font-bold highlight-qty">{accessoryQuantitySum.toLocaleString()}</td>
                            <td className="col-unit text-center font-bold">개</td>
                            <td className="col-price"></td>
                            <td className="col-total text-right font-bold erp-subtotal-amount">{accessoryTotalAmount.toLocaleString()}원</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>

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
                  <h3>2. 부자재는 챙기셨나요?</h3>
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
                            {vatIncluded(matched.price).toLocaleString()}원 / {matched.unit || "개"}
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

            {/* [단계 3] 배송 정보 입력 */}
            <div className="checkout-card">
              <h3>3. 배송 정보 입력</h3>
              
              {!user && (
                <div className="non-member-banner">
                  <p>주문 완료를 위해 로그인이 필요합니다.</p>
                  <button 
                    type="button" 
                    className="btn-auth-trigger"
                    onClick={openLoginModal}
                  >
                    로그인 / 회원가입 하기
                  </button>
                </div>
              )}

              <div className="checkout-form-grid">
                <div className="form-group-checkout">
                  <label htmlFor="customer_name">받는 사람 / 주문자명 <span className="req">*</span></label>
                  <input
                    id="customer_name"
                    type="text"
                    placeholder="받는 분 성함 또는 주문자명을 입력해 주세요"
                    value={customer.name}
                    onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group-checkout">
                  <label htmlFor="customer_company">업체명 <span className="opt">(선택)</span></label>
                  <input
                    id="customer_company"
                    type="text"
                    placeholder="업체명 또는 상호를 입력하세요"
                    value={customer.company_name}
                    onChange={(e) => setCustomer({ ...customer, company_name: e.target.value })}
                  />
                </div>

                <div className="form-group-checkout">
                  <label htmlFor="customer_phone">연락처 <span className="req">*</span></label>
                  <input
                    id="customer_phone"
                    type="tel"
                    placeholder="받는 분 연락처를 입력해 주세요 (숫자 10자리 이상)"
                    value={customer.phone}
                    onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group-checkout">
                  <label htmlFor="customer_email">이메일 <span className="opt">(선택)</span></label>
                  <input
                    id="customer_email"
                    type="email"
                    placeholder="주문 확인용 이메일 주소를 입력해 주세요"
                    value={customer.email || ""}
                    onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                  />
                </div>

                <div className="form-group-checkout">
                  <label htmlFor="customer_address">배송주소 <span className="req">*</span></label>
                  <div className="checkout-address-search-row">
                    <input
                      id="customer_address"
                      type="text"
                      placeholder="우측 '주소 검색' 버튼을 클릭해 주세요"
                      value={customer.address}
                      onClick={handleAddressSearch}
                      readOnly
                      required
                    />
                    <button 
                      type="button" 
                      className="btn-checkout-address-search"
                      onClick={handleAddressSearch}
                    >
                      주소 검색
                    </button>
                  </div>
                </div>

                <div className="form-group-checkout">
                  <label htmlFor="customer_address_detail">상세주소 <span className="opt">(선택)</span></label>
                  <input
                    id="customer_address_detail"
                    type="text"
                    placeholder="상세 호수 및 상세 정보를 입력해 주세요"
                    value={customer.address_detail}
                    onChange={(e) => setCustomer({ ...customer, address_detail: e.target.value })}
                  />
                </div>

                <div className="form-group-checkout-datetime">
                  <div className="datetime-field">
                    <label htmlFor="customer_delivery_date">희망배송일 <span className="opt">(선택)</span></label>
                    <input
                      id="customer_delivery_date"
                      type="date"
                      value={customer.delivery_date}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setCustomer({ 
                          ...customer, 
                          delivery_date: newDate,
                          delivery_time: newDate ? customer.delivery_time : "" 
                        });
                      }}
                    />
                  </div>
                  <div className="datetime-field">
                    <label htmlFor="customer_delivery_time">희망시간 {customer.delivery_date && <span className="req">*</span>}</label>
                    <select
                      id="customer_delivery_time"
                      value={customer.delivery_time || ""}
                      onChange={(e) => setCustomer({ ...customer, delivery_time: e.target.value })}
                      disabled={!customer.delivery_date}
                    >
                      <option value="">시간 선택</option>
                      {DELIVERY_TIME_OPTIONS.map((time) => (
                        <option key={time} value={time}>
                          {time}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 🏗️ 현장 배송 조건 입력 필드 */}
                <div className="form-group-checkout-radio-row">
                  <div className="radio-field">
                    <div className="checkout-optional-label-row"><label>엘리베이터 유무 <span className="opt">(선택)</span></label>{hasElevator && <button type="button" onClick={() => setHasElevator("")}>선택 해제</button>}</div>
                    <div className="checkout-radio-group">
                      <label className={`checkout-radio-label ${hasElevator === "yes" ? "active" : ""}`}>
                        <input
                          type="radio"
                          name="elevator"
                          value="yes"
                          checked={hasElevator === "yes"}
                          onChange={() => setHasElevator("yes")}
                        />
                        <div className="checkout-radio-text-box">
                          <strong>있음</strong>
                          <span>사용 가능</span>
                        </div>
                      </label>
                      <label className={`checkout-radio-label ${hasElevator === "no" ? "active" : ""}`}>
                        <input
                          type="radio"
                          name="elevator"
                          value="no"
                          checked={hasElevator === "no"}
                          onChange={() => setHasElevator("no")}
                        />
                        <div className="checkout-radio-text-box">
                          <strong>없음</strong>
                          <span>계단 이동</span>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="radio-field">
                    <div className="checkout-optional-label-row"><label>양중 작업(계단 운반) <span className="opt">(선택)</span></label>{needCarry && <button type="button" onClick={() => setNeedCarry("")}>선택 해제</button>}</div>
                    <div className="checkout-radio-group">
                      <label className={`checkout-radio-label ${needCarry === "no" ? "active" : ""}`}>
                        <input
                          type="radio"
                          name="carry"
                          value="no"
                          checked={needCarry === "no"}
                          onChange={() => setNeedCarry("no")}
                        />
                        <div className="checkout-radio-text-box">
                          <strong>불필요</strong>
                          <span>1층 하차</span>
                        </div>
                      </label>
                      <label className={`checkout-radio-label ${needCarry === "yes" ? "active" : ""}`}>
                        <input
                          type="radio"
                          name="carry"
                          value="yes"
                          checked={needCarry === "yes"}
                          onChange={() => setNeedCarry("yes")}
                        />
                        <div className="checkout-radio-text-box">
                          <strong>필요</strong>
                          <span>운임 협의</span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="form-group-checkout full-width">
                  <label htmlFor="customer_memo">요청사항 <span className="opt">(선택)</span></label>
                  <textarea
                    id="customer_memo"
                    placeholder="배송 혹은 시공 시 요청사항이 있으시면 적어주세요"
                    value={customer.memo}
                    onChange={(e) => setCustomer({ ...customer, memo: e.target.value })}
                    rows={3}
                  />
                </div>
              </div>
            </div>

            {/* [단계 4] 배송 방식 선택 */}
            <div className="checkout-card">
              <h3>4. 배송 방식 선택</h3>
              <p className="delivery-status-note">{SHIPPING_COD_NOTICE_TEXT}</p>
              <div className="delivery-methods-grid">
                
                {/* 브랜드별로 무료/착불을 독립 적용하는 기본 배송 */}
                <div
                  className={`delivery-method-card ${preferredDeliveryMethod === "auto" ? "active" : ""}`}
                  onClick={() => setDeliveryMethod("auto")}
                >
                  <div className="delivery-card-header">
                    <input
                      type="radio"
                      name="delivery_method_select"
                      checked={preferredDeliveryMethod === "auto"}
                      onChange={() => setDeliveryMethod("auto")}
                    />
                    <strong>브랜드별 기본배송</strong>
                  </div>
                  <div className="delivery-card-body">
                    <div className="delivery-card-desc">{DECOTILE_NOTICE_TEXT}</div>
                    <p className="delivery-status-note">같은 브랜드 상품만 함께 배송됩니다. 조건을 충족한 브랜드는 무료배송, 나머지 브랜드는 대신화물 착불로 각각 배송됩니다.</p>
                    <div className="delivery-info-item">
                      <span className="info-label">배송비:</span>
                      <span className="info-val">{defaultShippingQuote.feeLabel}</span>
                    </div>
                    {defaultShippingQuote.groups.map(group => (
                      <div key={group.id} className="delivery-status-note">
                        <strong>{group.brandLabel}</strong>
                        {group.decotileBoxes > 0 && <span> · 데코타일 {group.decotileBoxes}평</span>}
                        <div>{group.methodLabel} · {group.feeLabel}</div>
                        {!group.eligible && group.brand && group.decotileBoxes > 0 && (
                          <div>{Math.max(0, DECOTILE_FREE_SHIPPING_BOXES - group.decotileBoxes)}박스 추가 시 이 브랜드 배송 무료</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 대신화물 배송 카드 */}
                <div 
                  className={`delivery-method-card ${preferredDeliveryMethod === "cargo" ? "active" : ""}`}
                  onClick={() => setDeliveryMethod("cargo")}
                >
                  <div className="delivery-card-header">
                    <input 
                      type="radio" 
                      name="delivery_method_select" 
                      checked={preferredDeliveryMethod === "cargo"}
                      onChange={() => setDeliveryMethod("cargo")}
                    />
                    <strong>대신화물 지점 배송</strong>
                  </div>
                  <div className="delivery-card-body">
                    <div className="delivery-card-desc">기본 배송 방식입니다. 인근 대신화물 지점에서 수령합니다.</div>
                    <div className="delivery-info-item">
                      <span className="info-label">수령 방식:</span>
                      <span className="info-val">대신화물 지점 직접 내방 수령</span>
                    </div>
                    <div className="delivery-info-item">
                      <span className="info-label">배송비:</span>
                      <span className="info-val text-warning">{getShippingQuote(checkoutItems, "cargo").feeLabel}</span>
                    </div>
                    <span className="delivery-status-note">* 주문 확인 후 주소와 가장 가까운 지점으로 발송됩니다.</span>
                  </div>
                </div>

                {/* 경동화물 배송 카드 */}
                <div className={`delivery-method-card ${preferredDeliveryMethod === "kyungdong" ? "active" : ""}`} onClick={() => setDeliveryMethod("kyungdong")}>
                  <div className="delivery-card-header">
                    <input type="radio" name="delivery_method_select" checked={preferredDeliveryMethod === "kyungdong"} onChange={() => setDeliveryMethod("kyungdong")} />
                    <strong>경동화물 지점 배송</strong>
                  </div>
                  <div className="delivery-card-body">
                    <div className="delivery-card-desc">인근 경동화물 영업소에서 직접 수령합니다.</div>
                    <div className="delivery-info-item"><span className="info-label">수령 방식:</span><span className="info-val">경동화물 지점 직접 내방 수령</span></div>
                    <div className="delivery-info-item"><span className="info-label">배송비:</span><span className="info-val text-warning">{getShippingQuote(checkoutItems, "kyungdong").feeLabel}</span></div>
                    <span className="delivery-status-note">* 주문 확인 후 수령 지점과 운임을 안내드립니다.</span>
                  </div>
                </div>

                {/* 퀵 배송 카드 */}
                <div 
                  className={`delivery-method-card ${preferredDeliveryMethod === "quick" ? "active" : ""}`}
                  onClick={() => setDeliveryMethod("quick")}
                >
                  <div className="delivery-card-header">
                    <input 
                      type="radio" 
                      name="delivery_method_select" 
                      checked={preferredDeliveryMethod === "quick"}
                      onChange={() => setDeliveryMethod("quick")}
                    />
                    <strong>퀵 배송 (용달 화물)</strong>
                  </div>
                  <div className="delivery-card-body">
                    <div className="delivery-card-desc">재고 및 주문 접수 시간을 확인한 후 화물 용달 차량으로 당일 배송해 드립니다.</div>
                    <div className="delivery-info-item">
                      <span className="info-label">수령 방식:</span>
                      <span className="info-val">당일 용달 화물 수령 (재고/시간 확인 후 가능)</span>
                    </div>
                    <div className="delivery-info-item">
                      <span className="info-label">배송비:</span>
                      <span className="info-val text-warning">{getShippingQuote(checkoutItems, "quick").feeLabel}</span>
                    </div>
                    <span className="delivery-status-note">* 당일 발송 여부는 주문 확인 후 해피콜로 안내드립니다.</span>
                  </div>
                </div>

                {/* 직접 수령 카드 */}
                <div 
                  className={`delivery-method-card ${preferredDeliveryMethod === "pickup" ? "active" : ""}`}
                  onClick={() => setDeliveryMethod("pickup")}
                >
                  <div className="delivery-card-header">
                    <input 
                      type="radio" 
                      name="delivery_method_select" 
                      checked={preferredDeliveryMethod === "pickup"}
                      onChange={() => setDeliveryMethod("pickup")}
                    />
                    <strong>사무실 직접 수령</strong>
                  </div>
                  <div className="delivery-card-body">
                    <div className="delivery-card-desc">하남에 위치한 동경바닥재 사무실/물류센터에 직접 방문하여 수령하시는 방식입니다.</div>
                    <div className="delivery-info-item">
                      <span className="info-label">수령 위치:</span>
                      <span className="info-val">경기 하남시 서하남로 37 (1층)</span>
                    </div>
                    <div className="delivery-info-item">
                      <span className="info-label">배송비:</span>
                      <span className="info-val text-free">{getShippingQuote(checkoutItems, "pickup").feeLabel}</span>
                    </div>
                    <span className="delivery-status-note" style={{ color: 'var(--primary)', fontWeight: '600' }}>* 방문 전 상품 준비 완료 여부 확인이 반드시 필요합니다.</span>
                  </div>
                </div>
              </div>

              {/* 대신화물 수령지 선택 패널 */}
              {isFreightDelivery && (
                <div className="freight-branch-selector-box">
                  <label>{freightCarrierLabel} 수령 지점 지정 <span className="opt">(선택)</span></label>
                  <p className="delivery-status-note">적용 브랜드: {freightGroups.map(group => group.brandLabel).join(" · ")}</p>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input 
                      type="text" 
                      placeholder="희망하시는 수령 지점명 (미입력 시 주문 후 안내)"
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
                          value={selectedFreightBranch.address} 
                          onChange={(e) => updateSelectedFreightBranch({ ...selectedFreightBranch, address: e.target.value })}
                        />
                      </div>
                      <div className="form-group-checkout" style={{ gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-light)' }}>지점 연락처</span>
                        <input 
                          type="text" 
                          value={selectedFreightBranch.phone} 
                          onChange={(e) => updateSelectedFreightBranch({ ...selectedFreightBranch, phone: e.target.value })}
                        />
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-light)', lineHeight: '1.4' }}>
                      💡 지점을 입력하지 않아도 주문 가능합니다. 주문 확인 후 수령 가능한 {freightCarrierLabel} 지점을 안내드립니다.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* [단계 5] 결제 방식 선택 */}
            <div className="checkout-card">
              <h3>5. 결제 방식 선택</h3>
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
                    <span>주문 접수 후 무통장 입금 계좌로 입금하는 방식입니다.</span>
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
                    <span>동경바닥재 본사/매장에 직접 방문하여 결제하는 방식입니다.</span>
                  </div>
                </label>
              </div>
              {bankTransfer && (
                <label style={{display:"flex",alignItems:"center",gap:10,padding:"16px 0",cursor:"pointer"}}>
                  <input type="checkbox" checked={invoiceRequested} onChange={e => setInvoiceRequested(e.target.checked)}
                    style={{width:20,height:20,accentColor:"#176448"}} />
                  세금계산서 발행 요청
                </label>
              )}
            </div>
          </div>

          {/* 2. 오른쪽: 최종 결제 금액 요약 및 주문하기 버튼 */}
          <div className="checkout-right-section">
            <div className="summary-sticky-card">
              <h3>결제 금액 확인</h3>

              <div className="summary-detail-rows">
                <div className="summary-detail-row">
                  <span>자재 수량</span>
                  <span className="summary-val-highlight">
                    {materialPyeongSum > 0 ? `${materialPyeongSum.toLocaleString()}평` : `${materialQuantitySum.toLocaleString()}개`}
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
                    {shippingQuote.feeLabel}
                  </span>
                </div>
                {shippingQuote.groups.map(group => (
                  <div key={group.id} className="summary-detail-row">
                    <span>{group.brandLabel}<br /><small>{group.methodLabel}{group.decotileBoxes > 0 ? ` · 데코타일 ${group.decotileBoxes}평` : ""}</small></span>
                    <span>{group.feeLabel}</span>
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
                  <div className="total-row"><span>공급가액</span><strong>{(invoiceGross - invoiceVat).toLocaleString()}원</strong></div>
                  <div className="total-row"><span>포함된 부가세 (10%)</span><strong>{invoiceVat.toLocaleString()}원</strong></div>
                </div>
                <p className="vat-notice">
                  모든 상품 가격에 부가세 10%가 포함되어 있습니다. 세금계산서 신청 여부에 따라 금액이 달라지지 않습니다.
                  {shippingQuote.hasCod && <><br />* 착불 운임은 주문금액에 포함되지 않으며 수령 시 별도로 결제합니다.</>}
                </p>
              </div>

              {/* 결제 수단별 상세 안내 카드박스 */}
              {(paymentMethod === "계좌이체" || paymentMethod === "bank_transfer" || !paymentMethod) && (
                <div className="checkout-bank-transfer-box">
                  <strong>💳 계좌이체 안내</strong>
                  <div className="bank-info-grid">
                    <div className="bank-info-row">
                      <span className="bank-info-label">은행명</span>
                      <span className="bank-info-val">NH농협은행</span>
                    </div>
                    <div className="bank-info-row">
                      <span className="bank-info-label">계좌번호</span>
                      <span className="bank-info-val">301-0298-9197-81</span>
                    </div>
                    <div className="bank-info-row">
                      <span className="bank-info-label">예금주</span>
                      <span className="bank-info-val">(주)동경바닥재</span>
                    </div>
                  </div>
                  <div className="bank-guideline" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <p style={{ margin: 0 }}>• 주문 접수 후 입금 확인이 완료되면 상품 준비가 시작됩니다.</p>
                    <p style={{ margin: 0 }}>• 입금자명과 주문자명이 다를 경우 주문 요청사항에 입금자명을 작성해 주세요.</p>
                  </div>
                </div>
              )}

              {(paymentMethod === "동경바닥재 방문결제" || paymentMethod === "store_payment") && (
                <div className="checkout-bank-transfer-box store-payment-notice">
                  <strong>🏬 동경바닥재 방문결제 안내</strong>
                  <div className="bank-info-grid">
                    <div className="bank-info-row">
                      <span className="bank-info-label">방문주소</span>
                      <span className="bank-info-val">경기 하남시 서하남로 37 (동경바닥재)</span>
                    </div>
                    <div className="bank-info-row">
                      <span className="bank-info-label">운영시간</span>
                      <span className="bank-info-val">평일 07:00 ~ 18:00 / 주말 07:00 ~ 12:00</span>
                    </div>
                    <div className="bank-info-row">
                      <span className="bank-info-label">문의전화</span>
                      <span className="bank-info-val">02-487-9775</span>
                    </div>
                  </div>
                  <div className="bank-guideline" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <p style={{ margin: 0 }}>• 동경바닥재 본사/매장에 직접 방문하여 결제하는 방식입니다.</p>
                    <p style={{ margin: 0 }}>• 방문 전 상품 재고와 준비 여부를 반드시 확인해 주세요.</p>
                  </div>
                </div>
              )}

              {errorMsg && <div className="checkout-error-banner">{errorMsg}</div>}

              <div className="checkout-agreements-box" style={{ margin: '16px 0', padding: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', color: '#1e293b' }}>
                  <input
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
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', color: '#1e293b' }}>
                  <input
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
              </div>

              <BusinessOrderVerification
                key={verificationUserId || "guest"}
                userId={verificationUserId}
                gate={activeBusinessCheck?.gate}
                loading={!activeBusinessCheck || activeBusinessCheck.loading}
                failed={activeBusinessCheck?.failed}
                onRefresh={refreshBusinessCheck}
              />
              {import.meta.env.VITE_VERCEL_ENV === "preview" && (
                <button type="button" className="btn-order-submit"
                  style={{background:"#2578ed",marginBottom:12}}
                  onClick={() => window.location.assign("/toss-checkout")}>
                  간편결제 테스트 · 예시 자재 3종
                </button>
              )}
              <button
                type="submit"
                className="btn-order-submit"
                disabled={loading || (Boolean(verificationUserId) && !mayOrder(activeBusinessCheck?.gate))}
              >
                {loading ? "주문 접수 중..." : "최종 주문하기"}
              </button>
              
              <button 
                type="button" 
                className="btn-back-to-cart"
                onClick={() => navigate("/cart")}
                disabled={loading}
              >
                장바구니로 돌아가기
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
