import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Heart, Menu, Minus, PackageCheck,
  Plus, Search, ShoppingBag, ShoppingCart, SlidersHorizontal, Trash2,
  Truck, UserRound, X, Layers3, Home, ClipboardList, LoaderCircle
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useEstimateCart } from "../../contexts/EstimateCartContext";
import { fetchFilteredProducts, fetchHomeProducts } from "../../utils/supabaseFetcher";
import { supabase } from "../../lib/supabaseClient";
import { getProductImageUrl } from "../../utils/productImageResolver";
import { formatProductTitle, getProductUnit, isKccDecotileProduct } from "../../utils/brandUtils";
import { isProductSoldOut } from "../../utils/soldOutUtils";
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from "../../config/categoryConfig";
import "./SalesApp.css";

// The app intentionally shares the web site's AuthContext, cart, image resolver,
// catalog fetcher and /checkout route. It never creates a parallel order/payment flow.
const CATEGORIES = [
  { label: "데코타일", image: "/images/categories/category-deco-tile.webp" },
  { label: "장판", image: "/images/categories/category-cushion-floor.webp" },
  { label: "마루", image: "/images/categories/category-wood-flooring.webp" },
  { label: "벽지", image: "/images/categories/category-wallpaper.webp" },
  { label: "카페트타일", image: "/images/categories/category-carpet-tile.webp" },
  ...(!HIDE_SUB_MATERIALS ? [{ label: "부자재", image: "/images/categories/category-accessories.webp" }] : []),
];
const BRAND_FILTERS = {
  "데코타일": ["전체", "KCC", "동신", "재영", "LX", "녹수", "현대", "대진"],
  "장판": ["전체", "LX", "KCC", "현대"],
  "마루": ["전체", "이건", "동화", "구정", "한솔"],
  "벽지": ["전체", "LX", "개나리", "신한", "제일", "서울"],
  "카페트타일": ["전체", "스완", "어반", "코오롱"],
  "부자재": ["전체"],
};
const currency = (amount) => new Intl.NumberFormat("ko-KR").format(amount) + "원";
function numberPrice(value) {
  if (typeof value === "number") return Number.isFinite(value) ? Math.max(0, value) : 0;
  const parsed = Number(String(value ?? "").replace(/[^0-9]/g, ""));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}
function isPrivileged(user) {
  return user?.role === "admin" || user?.role === "staff";
}
// Follow the current public web catalog policy: KCC deco tile is shown to the
// public; other prices are only shown to admin/staff until site-wide approval
// rules are implemented centrally. Do not assume business-number entry = approval.
function canShowPrice(product, user) {
  return isKccDecotileProduct(product) || isPrivileged(user);
}
function productName(product) {
  return formatProductTitle(product) || product?.name || product?.code || "자재";
}
function isDisplayable(product) {
  return product?.active !== false && (!HIDE_SUB_MATERIALS || !isSubMaterialCategory(product));
}
function ProductImage({ product, className = "" }) {
  const source = getProductImageUrl(product) || "/images/no-image.svg";
  return (
    <div className={"dk-sales-product-image " + className}>
      <img src={source} loading="lazy" alt={productName(product)} onError={(event) => {
        const fallback = "/images/no-image.svg";
        if (!event.currentTarget.src.endsWith(fallback)) event.currentTarget.src = fallback;
      }} />
    </div>
  );
}
function ProductCard({ product, user, onOpen }) {
  const soldOut = isProductSoldOut(product);
  const price = numberPrice(product.price);
  const visible = canShowPrice(product, user) && price > 0;
  return (
    <button className="dk-sales-product-card" type="button" onClick={() => onOpen(product)}>
      <ProductImage product={product} />
      <div className="dk-sales-product-meta">
        <div className="dk-sales-product-brand">{product.brand || "동경바닥재"} · {product.category || "자재"}</div>
        <div className="dk-sales-product-name">{productName(product)}</div>
        <div className="dk-sales-product-code">{product.code || ""} {product.specs?.thickness ? "· " + product.specs.thickness : ""}</div>
        <div className="dk-sales-product-bottom">
          <strong>{soldOut ? "품절" : visible ? currency(price) : "가격문의"}</strong>
          <span>{soldOut ? "문의" : <Plus size={17} strokeWidth={2.5}/>}</span>
        </div>
      </div>
    </button>
  );
}
function SectionHeading({ eyebrow, title, side, onSide }) {
  return (
    <div className="dk-sales-section-title">
      <div><span>{eyebrow}</span><h2>{title}</h2></div>
      {side && <button type="button" onClick={onSide}>{side}<ArrowRight size={15}/></button>}
    </div>
  );
}
export default function SalesApp() {
  const navigate = useNavigate();
  const { user, openLoginModal } = useAuth();
  const { cartItems, cartCount, addToCart, updateQuantity, removeFromCart, setPendingDirectOrder } = useEstimateCart();
  const [tab, setTab] = useState("home");
  const [category, setCategory] = useState("전체");
  const [brand, setBrand] = useState("전체");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [checkingPrice, setCheckingPrice] = useState(false);
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [sort, setSort] = useState("recommended");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "동경바닥재 | 자재판매 앱";
    let manifestLink = document.querySelector('link[rel="manifest"]');
    const previousManifest = manifestLink?.getAttribute("href");
    if (!manifestLink) {
      manifestLink = document.createElement("link");
      manifestLink.rel = "manifest";
      document.head.appendChild(manifestLink);
    }
    manifestLink.setAttribute("href", "/sales-app.webmanifest");
    return () => {
      document.title = previousTitle;
      if (previousManifest) manifestLink.setAttribute("href", previousManifest);
      else manifestLink.remove();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetchHomeProducts(12).then((rows) => {
      if (alive) setFeatured((rows || []).filter(isDisplayable).slice(0, 8));
    }).catch(() => { if (alive) setFeatured([]); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 320);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    setPage(0);
    setHasMore(false);
    setLoading(true);
    setLoadError("");
    fetchFilteredProducts({
      category: category === "전체" ? null : category,
      brand: brand === "전체" ? null : brand,
      searchText: query,
      page: 0,
      pageSize: 48,
      signal: controller.signal,
    }).then((result) => {
      if (!alive) return;
      setItems((result.items || result || []).filter(isDisplayable));
      setHasMore(Boolean(result.hasMore));
    }).catch((error) => {
      if (!alive || error?.name === "AbortError") return;
      setLoadError("자재 목록을 불러오지 못했습니다. 다시 시도해 주세요.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; controller.abort(); };
  }, [category, brand, query]);

  const loadNext = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await fetchFilteredProducts({
        category: category === "전체" ? null : category,
        brand: brand === "전체" ? null : brand,
        searchText: query,
        page: next,
        pageSize: 48,
      });
      setItems((prev) => {
        const known = new Set(prev.map(p => String(p.id)));
        return [...prev, ...(result.items || result || []).filter(p => isDisplayable(p) && !known.has(String(p.id)))];
      });
      setPage(next);
      setHasMore(Boolean(result.hasMore));
    } catch {
      setNotice("추가 상품을 불러오지 못했습니다.");
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, category, brand, query]);

  const shownItems = useMemo(() => {
    // Server search spans categories. Keep the selected client filters as well.
    const filtered = items.filter((p) =>
      (category === "전체" || p.category === category) &&
      (brand === "전체" || String(p.brand || "").includes(brand))
    );
    if (sort === "name") return [...filtered].sort((a, b) => productName(a).localeCompare(productName(b), "ko"));
    return filtered;
  }, [items, category, brand, sort]);

  const openCatalog = (chosen = "전체") => {
    setCategory(chosen);
    setBrand("전체");
    setSearchInput("");
    setTab("catalog");
    setSelectedProduct(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openProduct = (p) => { setSelectedProduct(p); setQuantity(1); };
  const switchTab = (next) => {
    setTab(next);
    setSelectedProduct(null);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const putInCart = async (product, direct = false) => {
    if (!user?.isLoggedIn) {
      openLoginModal();
      return;
    }
    if (!canShowPrice(product, user)) {
      setNotice("현재 사이트의 가격 공개 정책상 가격문의가 필요한 상품입니다.");
      return;
    }
    if (isProductSoldOut(product)) { setNotice("품절 상품입니다. 고객센터에 문의해 주세요."); return; }
    if (!supabase || !Number.isSafeInteger(Number(product.product_id))) {
      setNotice("실시간 판매가를 확인할 수 없는 상품입니다. 사이트 상품 상세를 확인해 주세요.");
      return;
    }
    setCheckingPrice(true);
    try {
      // Fetch the price from the same live product row the site uses.
      // Never trust a locally cached or static catalog price for a purchase.
      const { data, error } = await supabase.from("products")
        .select("id, product_code, price, is_active")
        .eq("id", Number(product.product_id)).single();
      if (error || !data || !data.is_active) throw new Error("상품 판매 상태를 확인할 수 없습니다.");
      if (data.product_code && product.code &&
          String(data.product_code).replace(/\s/g, "") !== String(product.code).replace(/\s/g, "")) {
        throw new Error("상품 코드가 변경되었습니다. 목록을 새로 확인해 주세요.");
      }
      const livePrice = numberPrice(data.price);
      if (!livePrice) throw new Error("등록 판매가가 없어 주문할 수 없습니다.");
      const unit = getProductUnit(product);
      const cover = getProductImageUrl(product) || "/images/no-image.svg";
      const chosenQuantity = Math.max(1, Math.floor(Number(quantity) || 1));
      const name = productName(product);
      const payload = {
        id: product.id, product_id: product.product_id, productId: product.product_id,
        code: product.code || "", product_code: product.code || "",
        brand: product.brand || "", category: product.category || "", line: product.line || "",
        name, product_name: name, productName: name,
        spec: product.specs?.size || "표준규격", specs: product.specs || null,
        packing: product.specs?.packing || "", thickness: product.thickness || product.specs?.thickness || "",
        thumbnail: cover, image: cover, imageUrl: cover,
        price: livePrice, unit_price: livePrice, unitPrice: livePrice,
        unit, quantity: chosenQuantity, amount: livePrice * chosenQuantity, subtotal: livePrice * chosenQuantity,
      };
      if (direct) {
        setPendingDirectOrder(payload);
        navigate("/checkout", { state: { purchaseMode: "buyNow", buyNowItem: payload } });
      } else {
        addToCart(payload);
        setNotice("장바구니에 담았습니다.");
        setSelectedProduct(null);
      }
    } catch (error) {
      setNotice(error?.message || "상품 판매가 확인에 실패했습니다.");
    } finally {
      setCheckingPrice(false);
    }
  };
  const subtotal = cartItems.reduce((sum, item) =>
    sum + (numberPrice(item.price || item.unit_price) * Math.max(1, Number(item.quantity) || 1)), 0);
  const soldOutInCart = cartItems.some(isProductSoldOut);
  const unpricedInCart = cartItems.some(item => numberPrice(item.price || item.unit_price) <= 0);
  const payable = Boolean(user?.isLoggedIn) && cartItems.length > 0 && !soldOutInCart && !unpricedInCart;
  const navItems = [
    { id: "home", label: "홈", Icon: Home },
    { id: "catalog", label: "자재찾기", Icon: Layers3 },
    { id: "cart", label: "장바구니", Icon: ShoppingCart },
    { id: "orders", label: "주문내역", Icon: ClipboardList },
  ];
  const goNav = (id) => id === "orders"
    ? (user?.isLoggedIn ? navigate("/orders") : openLoginModal())
    : switchTab(id);

  return (
    <div className="dk-sales">
      <div className="dk-sales-shell">
        <header className="dk-sales-header">
          <button className="dk-sales-brand" type="button" onClick={() => switchTab("home")} aria-label="판매 앱 홈">
            <span className="dk-sales-logo">DK</span>
            <span><strong>동경바닥재</strong><small>FLOORING MATERIAL STORE</small></span>
          </button>
          <div className="dk-sales-header-actions">
            <button title="장바구니" aria-label="장바구니" type="button" onClick={() => switchTab("cart")}>
              <ShoppingBag size={23}/>{cartCount > 0 && <i>{cartCount}</i>}
            </button>
            <button title="내 정보" aria-label="내 정보" type="button" onClick={() => user?.isLoggedIn ? navigate("/mypage") : openLoginModal()}><UserRound size={23}/></button>
            <button aria-label="더보기" className="dk-sales-menu-toggle" type="button" onClick={() => setMenuOpen(!menuOpen)}><Menu size={22}/></button>
          </div>
        </header>
        {menuOpen && <div className="dk-sales-more">
          <button type="button" onClick={() => goNav("orders")}>주문내역 보기 <ChevronRight size={16}/></button>
          <button type="button" onClick={() => navigate("/mypage")}>내정보 <ChevronRight size={16}/></button>
          <button type="button" onClick={() => switchTab("catalog")}>자재 전체 보기 <ChevronRight size={16}/></button>
        </div>}

        {tab === "home" && <main className="dk-sales-main">
          <section className="dk-sales-intro"><p>동경바닥재 공식 자재판매</p><h1>필요한 자재,<br/>빠르게 찾고 바로 주문</h1></section>
          <div className="dk-sales-search" onClick={() => switchTab("catalog")}>
            <Search size={21}/><input value={searchInput} onClick={(e)=>e.stopPropagation()} onFocus={()=>setTab("catalog")} onChange={e=>setSearchInput(e.target.value)} placeholder="제품번호 · 제품명 · 브랜드 검색" aria-label="상품 검색"/>
            <button type="button" onClick={() => switchTab("catalog")} aria-label="검색"><ArrowRight size={20}/></button>
          </div>
          <section className="dk-sales-hero">
            <div className="dk-sales-hero-copy"><span>DK FLOOR DELIVERY</span><h2>데코타일 50평 이상<br/><em>무료배송</em></h2><p>동일 브랜드 주문 기준 · 배송 조건 확인</p><button type="button" onClick={() => openCatalog("데코타일")}>데코타일 보러가기 <ArrowRight size={16}/></button></div>
            <div className="dk-sales-hero-art"><Truck size={84} strokeWidth={1.4}/></div>
          </section>
          <div className="dk-sales-mini-notice"><PackageCheck size={19}/><span>방문수령 · 퀵배송 · 화물배송 선택 가능</span><ChevronRight size={16}/></div>
          <section className="dk-sales-section">
            <SectionHeading eyebrow="SHOP BY CATEGORY" title="카테고리로 찾기"/>
            <div className="dk-sales-categories">{CATEGORIES.map(c => <button key={c.label} type="button" onClick={() => openCatalog(c.label)}>
              <img src={c.image} alt="" loading="lazy"/><strong>{c.label}</strong>
            </button>)}</div>
          </section>
          <section className="dk-sales-section">
            <SectionHeading eyebrow="POPULAR MATERIALS" title="추천 자재" side="전체보기" onSide={() => openCatalog("전체")}/>
            <div className="dk-sales-product-grid">{featured.slice(0, 4).map(p => <ProductCard key={p.id} product={p} user={user} onOpen={openProduct}/>)}</div>
          </section>
          <section className="dk-sales-bottom-banner"><div><span>KCC · 동신 · LX · 재영</span><h3>자재 비교부터 주문까지</h3><p>상품과 가격은 기존 쇼핑몰과 동일한 데이터를 사용합니다.</p></div><ArrowRight size={21}/></section>
        </main>}

        {tab === "catalog" && <main className="dk-sales-main">
          <div className="dk-sales-page-head"><span>MATERIAL CATALOG</span><h1>자재찾기</h1><p>동경바닥재 쇼핑몰에 등록된 상품을 검색하세요.</p></div>
          <div className="dk-sales-search"><Search size={20}/><input autoFocus={false} value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder="TS5541P, KCC, 베이지 등" aria-label="상품 검색"/>{searchInput && <button type="button" onClick={() => setSearchInput("")} aria-label="검색 지우기"><X size={17}/></button>}</div>
          <div className="dk-sales-filter-row" aria-label="카테고리 필터">{["전체", ...CATEGORIES.map(c=>c.label)].map(c=><button type="button" key={c} className={category===c?"active":""} onClick={()=>{setCategory(c);setBrand("전체");}}>{c}</button>)}</div>
          <div className="dk-sales-filter-row dk-sales-brands" aria-label="브랜드 필터">{(BRAND_FILTERS[category] || ["전체","KCC","LX","동신","재영","현대"]).map(b=><button type="button" key={b} className={brand===b?"active":""} onClick={()=>setBrand(b)}>{b}</button>)}</div>
          <div className="dk-sales-results-heading"><strong>상품 목록 <span>{shownItems.length}개 표시</span></strong><button type="button" onClick={()=>setSort(sort==="recommended"?"name":"recommended")}><SlidersHorizontal size={15}/>{sort==="recommended"?"추천순":"이름순"}</button></div>
          {loadError && <div className="dk-sales-message">{loadError}</div>}
          {loading ? <div className="dk-sales-loading"><LoaderCircle className="spinning" size={25}/> 상품을 불러오는 중입니다</div>
            : shownItems.length ? <div className="dk-sales-product-grid">{shownItems.map(p => <ProductCard key={p.id} product={p} user={user} onOpen={openProduct}/>)}</div>
            : <div className="dk-sales-message">검색 결과가 없습니다. 다른 상품번호나 브랜드를 입력해 주세요.</div>}
          {hasMore && !loading && <button className="dk-sales-load-more" type="button" disabled={loadingMore} onClick={loadNext}>{loadingMore ? "불러오는 중..." : "상품 더 보기"} <ArrowRight size={16}/></button>}
        </main>}

        {tab === "cart" && <main className="dk-sales-main">
          <div className="dk-sales-page-head"><span>YOUR ORDER</span><h1>장바구니 <small>{cartCount}</small></h1><p>사이트와 연결된 장바구니입니다.</p></div>
          {cartItems.length === 0 ? <div className="dk-sales-empty"><ShoppingCart size={44}/><h3>담긴 자재가 없습니다</h3><p>상품을 선택해 장바구니에 담아보세요.</p><button type="button" onClick={()=>openCatalog()}>자재 둘러보기 <ArrowRight size={17}/></button></div>
          : <><div className="dk-sales-cart-list">{cartItems.map(item=> <div className="dk-sales-cart-item" key={item.id}>
            <ProductImage product={item}/><div><div className="dk-sales-item-brand">{item.brand} · {item.category}</div><strong>{item.name || item.product_name}</strong><small>{item.code || item.product_code} · {item.spec || item.specs?.size || ""}</small>
              <div className="dk-sales-cart-actions"><div className="dk-sales-qty"><button type="button" aria-label="수량 감소" onClick={()=>updateQuantity(item.id,Math.max(1,(Number(item.quantity)||1)-1))}><Minus size={16}/></button><span>{item.quantity || 1}</span><button type="button" aria-label="수량 증가" onClick={()=>updateQuantity(item.id,Math.min(999,(Number(item.quantity)||1)+1))}><Plus size={16}/></button></div><button aria-label="상품 삭제" type="button" onClick={()=>removeFromCart(item.id)}><Trash2 size={18}/></button></div>
            </div></div>)}</div>
            <div className="dk-sales-cart-summary"><div><span>상품 종류</span><strong>{cartItems.length}종</strong></div><div><span>상품 금액</span><strong>{user?.isLoggedIn && !unpricedInCart ? currency(subtotal) : "주문서에서 확인"}</strong></div><p>무료배송 여부·최종 할인·배송 방법은 기존 사이트 주문서에서 계산됩니다.</p></div>
            {(unpricedInCart || soldOutInCart) && <div className="dk-sales-cart-alert">가격문의 또는 품절 상품이 있습니다. 해당 상품을 제거해야 주문할 수 있습니다.</div>}
            <button type="button" className="dk-sales-checkout" disabled={Boolean(user?.isLoggedIn) && !payable} onClick={()=>payable?navigate("/checkout"):openLoginModal()}>{user?.isLoggedIn ? "주문·결제 진행" : "로그인하고 주문하기"} <ArrowRight size={20}/></button>
            <button type="button" className="dk-sales-cart-back" onClick={()=>openCatalog()}>자재 계속 둘러보기</button>
          </>}
        </main>}

        <nav className="dk-sales-bottom-nav" aria-label="앱 하단 메뉴">{navItems.map(({id,label,Icon})=><button type="button" key={id} onClick={()=>goNav(id)} className={tab===id?"active":""}><Icon size={22}/><span>{label}</span>{id==="cart"&&cartCount>0&&<em>{cartCount}</em>}</button>)}</nav>
      </div>
      {selectedProduct && <div className="dk-sales-sheet-overlay" role="presentation" onMouseDown={(e)=>{if(e.target===e.currentTarget)setSelectedProduct(null);}}>
        <section className="dk-sales-sheet" role="dialog" aria-modal="true" aria-label="상품 상세 및 구매">
          <div className="dk-sales-sheet-bar"/><button className="dk-sales-sheet-close" type="button" aria-label="닫기" onClick={()=>setSelectedProduct(null)}><X size={22}/></button>
          <ProductImage product={selectedProduct} className="dk-sales-sheet-photo"/>
          <span className="dk-sales-sheet-brand">{selectedProduct.brand} · {selectedProduct.category}</span>
          <h2>{productName(selectedProduct)}</h2><p>{selectedProduct.code}{selectedProduct.specs?.thickness ? " · "+selectedProduct.specs.thickness : ""}</p>
          <div className="dk-sales-sheet-spec"><div><span>규격</span><strong>{selectedProduct.specs?.size || "상품 상세 참조"}</strong></div><div><span>판매 단위</span><strong>{getProductUnit(selectedProduct)}</strong></div><div><span>포장</span><strong>{selectedProduct.specs?.packing || "판매 정보 확인"}</strong></div></div>
          <div className="dk-sales-sheet-price"><span>판매가</span><strong>{canShowPrice(selectedProduct,user) && numberPrice(selectedProduct.price)>0 ? currency(numberPrice(selectedProduct.price)) : "가격문의"}</strong></div>
          <div className="dk-sales-sheet-quantity"><strong>수량</strong><div className="dk-sales-qty"><button aria-label="수량 감소" type="button" onClick={()=>setQuantity(Math.max(1,quantity-1))}><Minus size={17}/></button><span>{quantity}</span><button aria-label="수량 증가" type="button" onClick={()=>setQuantity(Math.min(999,quantity+1))}><Plus size={17}/></button></div></div>
          <div className="dk-sales-sheet-actions">
            {(!canShowPrice(selectedProduct,user) || !numberPrice(selectedProduct.price) || isProductSoldOut(selectedProduct))
            ? <button className="primary" type="button" onClick={()=>navigate("/materials/"+encodeURIComponent(selectedProduct.id))}>상품 상세·가격 문의 <ArrowRight size={18}/></button>
            : <><button type="button" disabled={checkingPrice} onClick={()=>putInCart(selectedProduct,false)}><ShoppingCart size={18}/>장바구니</button><button className="primary" disabled={checkingPrice} type="button" onClick={()=>putInCart(selectedProduct,true)}>{checkingPrice?"가격 확인 중":"바로구매"}<ArrowRight size={18}/></button></>}
          </div>
        </section>
      </div>}
      {notice && <div className="dk-sales-toast" role="status"><Check size={17}/><span>{notice}</span><button type="button" aria-label="알림 닫기" onClick={()=>setNotice("")}><X size={15}/></button></div>}
    </div>
  );
}
