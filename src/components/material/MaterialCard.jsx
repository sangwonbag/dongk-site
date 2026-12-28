import { vatIncluded } from "../../utils/vatIncluded.js";
import { getSupplyPrice } from "../../utils/orderPricing.mjs";
import React, { useState, useMemo } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useEstimateCart } from '../../contexts/EstimateCartContext';
import { useAuth } from '../../contexts/AuthContext';
import { getProductImageCandidates, prefetchProductImage } from '../../utils/productImageResolver';
import { prefetchProductDetail } from '../../utils/supabaseFetcher';
import { getComputedBrand, getNormalizedThickness, formatProductTitle, getProductUnit, getKccLineup, isNoxConsultingProduct, isKccDecotileProduct } from '../../utils/brandUtils';
import { isDecoTile } from '../../utils/decotileUtils';
import { getDongshinMajorCategory, getDongshinDetailedLineup } from '../../utils/dongshinUtils';
import { isLxPrestigeProduct, hasLxPrestigeEir } from '../../utils/lxPrestigeUtils';
import { Skeleton, ImagePlaceholder, ProductImage } from '../ui';
import { isProductRecommended, getDisplayBrandName } from '../../constants/brandPriority';
import { isProductSoldOut } from '../../utils/soldOutUtils';
import { getConstructionPreviewProductId, getConstructionPreviewSlug, resolveConstructionPreviewProductId, fetchConstructionPreview } from '../../utils/constructionPreview.js';
import { getUniCatalogSpec, enrichUniCatalogProduct } from '../../utils/uniCatalogSpecs.js';
import './MaterialCard.css';
import { SamplebookToggle } from '../samplebook/SharedSamplebookControls';
import { metadataByCode, metadataById } from '../../data/productSearchMetadata.generated';

// Cache only verified published examples matched by product ID. No generic/incorrect room imagery.
const constructionPreviewCache = new Map();
const MaterialCard = ({ material: rawMaterial, priority = false, hidePrice = false, shareSelected, onShareToggle, compact = false }) => {
    const material = useMemo(() => enrichUniCatalogProduct(rawMaterial), [rawMaterial]);
    const uniSpec = getUniCatalogSpec(material);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const currentQuery = (searchParams.get('q') || searchParams.get('search') || '').trim();
    const { addToCart, setPendingDirectOrder } = useEstimateCart();
    const { user: currentUser } = useAuth();
    // 관리자·직원은 등록된 모든 상품 매출가를 조회할 수 있다.
    // 기존 KCC 데코타일 공개 가격 정책은 유지하며, 다른 고객에게는 단가를 공개하지 않는다.
    const isKccDeco = isKccDecotileProduct(material);
    const isPrivilegedViewer = currentUser?.role === 'admin' || currentUser?.role === 'staff';
    const isSoldOut = isProductSoldOut(material);
    const hidePublicPrice = hidePrice || (!isKccDeco && !isPrivilegedViewer);
    
    const [qty, setQty] = useState(1);
    const previewProductId = getConstructionPreviewProductId(material);
    const previewSlug = previewProductId ? null : getConstructionPreviewSlug(material);
    const previewKey = previewProductId ? `id:${previewProductId}` : previewSlug ? `slug:${previewSlug}` : null;
    const [previewUrl, setPreviewUrl] = useState(() => constructionPreviewCache.get(previewKey) || null);
    const [previewReady, setPreviewReady] = useState(false);
    const [previewHovered, setPreviewHovered] = useState(false);
    const previewRequestRef = React.useRef(null);
    React.useEffect(() => () => {
        previewRequestRef.current = null;
    }, []);
    const loadConstructionPreview = async () => {
        if (!previewKey || !supabase) return;
        if (constructionPreviewCache.has(previewKey)) {
            setPreviewUrl(constructionPreviewCache.get(previewKey));
            return;
        }
        if (previewRequestRef.current) return;
        const request = {};
        previewRequestRef.current = request;
        try {
            const dbId = previewProductId ?? await resolveConstructionPreviewProductId(supabase, previewSlug);
            if (previewRequestRef.current !== request || dbId === undefined) return;
            const url = dbId ? await fetchConstructionPreview(supabase, dbId) : null;
            if (previewRequestRef.current !== request || url === undefined) return;
            constructionPreviewCache.set(previewKey, url);
            setPreviewUrl(url);
        } catch {
            // Hover preview is optional; never interrupt product browsing.
        } finally {
            if (previewRequestRef.current === request) previewRequestRef.current = null;
        }
    };

    const meta = useMemo(() => {
        const codeKey = (material?.code || material?.product_code || '').trim().toUpperCase();
        return material?.searchMetadata || metadataByCode.get(codeKey) || metadataById.get(String(material?.id).toLowerCase()) || null;
    }, [material]);

    const displayTags = useMemo(() => {
        if (!meta) return [];
        const tags = [];
        if (meta.color_family && meta.color_family !== 'unknown') tags.push({ text: meta.color_family, type: 'color' });
        if (meta.pattern_type && meta.pattern_type !== 'unknown') tags.push({ text: meta.pattern_type, type: 'pattern' });
        if (meta.finish && meta.finish !== 'unknown') tags.push({ text: meta.finish, type: 'finish' });
        if (meta.spec_tag) tags.push({ text: meta.spec_tag, type: 'spec' });
        return tags.slice(0, 3);
    }, [meta]);

    const imageCandidates = useMemo(() => getProductImageCandidates(material), [material]);
    const coverUrl = imageCandidates[0] || "/images/no-image.svg";

    const hasOptions = material.sizeOptions && material.sizeOptions.length >= 2;
    const [selectedOption, setSelectedOption] = useState(() => {
        if (material.sizeOptions && material.sizeOptions.length > 0) {
            return material.sizeOptions[0];
        }
        return null;
    });

    const [prevMaterialId, setPrevMaterialId] = useState(material?.id);
    if (material?.id !== prevMaterialId) {
        setPrevMaterialId(material?.id);
        setQty(1);
        setSelectedOption(material?.sizeOptions && material.sizeOptions.length > 0 ? material.sizeOptions[0] : null);
    }

    const currentSpec = selectedOption ? selectedOption.spec : (material.specs?.size || material.spec || "");

    // Compute standard display name for cards and cart items
    const displayName = (() => {
        if (!material) return "";
        return formatProductTitle(material);
    })();

    const supplyPrice = getSupplyPrice(material);
    const registeredPrice = supplyPrice || (isPrivilegedViewer ? getSupplyPrice({ price: material.rawPrice }) : 0);
    const inquiryOnly = isNoxConsultingProduct(material);
    const canDisplayPrice = !hidePublicPrice && registeredPrice > 0 && (isPrivilegedViewer || !inquiryOnly);
    const canOrder = isKccDeco && !inquiryOnly && !isSoldOut && !hidePrice && supplyPrice > 0;
    const detailState = { initialProduct: material, initialQuantity: qty, initialSize: selectedOption?.label };

    const getSelection = () => ({
        id: selectedOption ? `${material.id}-${selectedOption.label}` : material.id,
        product_id: material.id,
        productId: material.id,
        brand: getComputedBrand(material),
        thickness: selectedOption?.thickness || material.thickness || getNormalizedThickness(material),
        category: material.category || null,
        line: material.line || "",
        name: displayName,
        product_name: displayName,
        code: material.code || material.product_code || null,
        product_code: material.code || material.product_code || null,
        spec: currentSpec || material.size_text || "표준규격",
        specs: selectedOption ? {
            thickness: selectedOption.thickness,
            size: selectedOption.spec,
            packing: selectedOption.package || ""
        } : (material.specs || null),
        packing: selectedOption ? (selectedOption.package || "") : (material.specs?.packing || material.package || "1박스 단위 판매"),
        unit: getProductUnit(material),
        quantity: qty,
        selectedSize: selectedOption?.label,
        thumbnail: coverUrl,
        image: coverUrl
    });

    const getOrderItem = () => ({
        ...getSelection(),
        price: supplyPrice,
        unit_price: supplyPrice,
        amount: supplyPrice * qty
    });

    const handleInquiry = (e) => {
        e.stopPropagation();
        navigate("/estimate/request", {
            state: {
                fromProduct: true, quoteItems: [getSelection()], workType: "자재만 구매",
                ...(isSoldOut && { requestMemo: "재입고 일정과 대체 가능한 자재를 알려 주세요." })
            }
        });
    };

    const handleAddToCart = (e) => {
        if (!canOrder) return handleInquiry(e);
        e.stopPropagation();
        // Guest carts merge at sign-in. Checkout still verifies the buyer.
        addToCart(getOrderItem());
    };

    const handleDirectBuy = (e) => {
        if (!canOrder) return handleInquiry(e);
        e.stopPropagation();
        const cartItem = getOrderItem();
        setPendingDirectOrder(cartItem);
        navigate("/checkout", { state: { purchaseMode: "buyNow", isDirect: true, directOrderItem: cartItem } });
    };

    const prefetchTimerRef = React.useRef(null);
    const handlePrefetch = () => {
        if (typeof window !== 'undefined' && !('ontouchstart' in window)) {
            if (prefetchTimerRef.current) clearTimeout(prefetchTimerRef.current);
            prefetchTimerRef.current = setTimeout(() => {
                prefetchProductDetail(material.id || material.slug);
                if (coverUrl && coverUrl !== '/images/no-image.svg') {
                    prefetchProductImage(coverUrl);
                }
            }, 100);
        }
    };
    const handleCancelPrefetch = () => {
        if (prefetchTimerRef.current) {
            clearTimeout(prefetchTimerRef.current);
            prefetchTimerRef.current = null;
        }
    };

    const rememberListPosition = (e) => {
        if (e) e.stopPropagation();
        if (window.matchMedia("(max-width: 767.98px)").matches) {
            sessionStorage.removeItem("materialsScrollY");
        } else {
            sessionStorage.setItem("materialsScrollY", window.scrollY.toString());
        }
        // Also save current path+query so "Back to list" in detail view works exactly
        sessionStorage.setItem("materialsLastUrl", window.location.pathname + window.location.search);
    };

    const handleGoDetail = (e) => {
        rememberListPosition(e);
        navigate(`/materials/${material.id}`, { state: detailState });
    };

    return (
        <div 
            className={`material-card${compact ? " material-card-compact" : ""}${onShareToggle ? " has-share-actions" : ""}${shareSelected ? " is-chosen" : ""}`} 
            onClick={(e) => handleGoDetail(e)}
            onMouseEnter={() => { handlePrefetch(); if (!compact) { setPreviewHovered(true); void loadConstructionPreview(); } }}
            onMouseLeave={() => { handleCancelPrefetch(); setPreviewHovered(false); }}
            onFocus={handlePrefetch}
        >
            <Link 
                to={`/materials/${material.id}`} 
                state={detailState}
                className="card-thumb"
                onClick={rememberListPosition}
            >
                <ProductImage
                    product={material}
                    src={coverUrl}
                    candidates={imageCandidates}
                    alt={displayName || material.code}
                    className="material-thumb"
                    fit={material.category === "부자재" ? "contain" : "cover"}
                    priority={priority}
                />
                {!compact && previewUrl && (
                    <img
                        src={previewUrl}
                        alt={`${displayName || material.code} 실제 시공사례`}
                        className={`material-construction-preview ${previewHovered && previewReady ? 'is-visible' : ''}`}
                        loading="lazy"
                        decoding="async"
                        onLoad={() => setPreviewReady(true)}
                        onError={() => { setPreviewUrl(null); setPreviewReady(false); }}
                    />
                )}
                {material.isNew && <span className="badge-new">NEW</span>}
                {isSoldOut && <span className="badge-sold-out-card">일시 품절</span>}
            </Link>

            <div className="card-info">
                <div className="card-brand-cat">
                    {material.category === '마루' ? (
                        <>
                            <span className="card-brand">{getComputedBrand(material)}</span>
                            <span className="card-cat-divider">·</span>
                            <span className="card-category">{material.materialType || "강마루"}</span>
                        </>
                    ) : material.category === '장판' ? (
                        <>
                            <span className="card-brand">
                                {(() => {
                                    const b = (material.brand || "").trim();
                                    const brandDisplay = (b.includes("현대") || b.includes("Hyundai")) ? "현대" 
                                                       : (b.includes("KCC")) ? "KCC" 
                                                       : (b.includes("LX") || b.includes("LG") || b.includes("하우시스")) ? "LX하우시스" 
                                                       : b;
                                    return `${brandDisplay} · ${getNormalizedThickness(material)}`;
                                })()}
                            </span>
                        </>
                    ) : (
                        <>
                            <span className="card-brand">{getDisplayBrandName(material, material.category) || getComputedBrand(material)}</span>
                            {material.category && <span className="card-cat-divider">|</span>}
                            <span className="card-category">{material.category}</span>
                        </>
                    )}
                </div>
                <Link 
                    to={`/materials/${material.id}`} 
                    state={detailState}
                    className="card-name"
                    onClick={rememberListPosition}
                    style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}
                >
                    {displayName}
                </Link>

                {compact && (material.code || material.product_code) && (
                    <div className="material-compact-code">{material.code || material.product_code}</div>
                )}
                {!compact && displayTags.length > 0 && (
                    <div className="card-tags-list">
                        {displayTags.map(tag => {
                            const isHighlighted = currentQuery && currentQuery.includes(tag.text);
                            return (
                                <span key={tag.text} className={`card-tag-chip ${isHighlighted ? 'highlighted' : ''}`}>
                                    #{tag.text}
                                </span>
                            );
                        })}
                    </div>
                )}
                
                {!compact && ((material.brand === 'KCC' || material.brand === 'KCC글라스' || (material.brand && material.brand.includes('KCC'))) && material.category === '데코타일' ? (
                    <div className="card-meta">
                        <div className="card-meta-item">
                            <span className="meta-label">제품군</span>
                            <span className="meta-value">{getKccLineup(material)}</span>
                        </div>
                        {(material.shape || material.specs?.shape) && (
                            <div className="card-meta-item">
                                <span className="meta-label">형태</span>
                                <span className="meta-value">{material.shape || material.specs?.shape}</span>
                            </div>
                        )}
                        <div className="card-meta-item">
                            <span className="meta-label">제품코드</span>
                            <span className="meta-value">{material.code || material.product_code}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">두께</span>
                            <span className="meta-value">{material.thickness || material.specs?.thickness || "3.0T"}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">규격</span>
                            <span className="meta-value">{material.specs?.size || material.size_text || material.spec}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">포장</span>
                            <span className="meta-value">
                                {material.specs?.pcs_per_box ? `${material.specs.pcs_per_box}/BOX` : (material.unit?.includes('매') ? `${material.unit.split('/')[0]}/BOX` : (material.specs?.packing || material.package || "BOX"))}
                            </span>
                        </div>
                    </div>
                ) : material.brand === '이건' && material.category === '마루' ? (
                    <div className="card-meta">
                        <div className="card-meta-item">
                            <span className="meta-label">라인업</span>
                            <span className="meta-value">{material.line}</span>
                        </div>
                        {material.collection && (
                            <div className="card-meta-item">
                                <span className="meta-label">제품군</span>
                                <span className="meta-value">{material.collection}</span>
                            </div>
                        )}
                        {material.series && (
                            <div className="card-meta-item">
                                <span className="meta-label">시리즈</span>
                                <span className="meta-value">{material.series}</span>
                            </div>
                        )}
                        {hasOptions && (
                            <div className="card-meta-item option-selector-item" onClick={(e) => e.stopPropagation()}>
                                <span className="meta-label">규격 선택</span>
                                <div className="card-option-chips">
                                    {material.sizeOptions.map(opt => (
                                        <button
                                            key={opt.label}
                                            type="button"
                                            className={`option-chip ${selectedOption?.label === opt.label ? 'active' : ''}`}
                                            onClick={() => setSelectedOption(opt)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="card-meta-item">
                            <span className="meta-label">규격</span>
                            <span className="meta-value">{currentSpec}</span>
                        </div>
                    </div>
                ) : ((material.brand === '동신' || (material.brand && material.brand.includes('동신'))) && material.category === '데코타일') ? (
                    <div className="card-meta">
                        <div className="card-meta-item">
                            <span className="meta-label">분류</span>
                            <span className="meta-value">{getDongshinMajorCategory(material)} · {getDongshinDetailedLineup(material)}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">코드</span>
                            <span className="meta-value">{material.code || material.product_code}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">두께</span>
                            <span className="meta-value">{material.thickness || material.specs?.thickness || "3.0T"}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">규격</span>
                            <span className="meta-value">{material.specs?.size || material.size_text || material.spec}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">포장</span>
                            <span className="meta-value">{material.specs?.packing || material.package || material.unit}</span>
                        </div>
                    </div>
                ) : isLxPrestigeProduct(material) ? (
                    <div className="card-meta">
                        <div className="card-meta-item">
                            <span className="meta-label">라인업</span>
                            <span className="meta-value">
                                프레스티지 5T
                                {hasLxPrestigeEir(material) && (
                                    <span className="badge-eir-inline" style={{ marginLeft: '6px', padding: '1px 6px', fontSize: '11px', fontWeight: '700', background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: '3px' }}>
                                        EIR
                                    </span>
                                )}
                            </span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">코드</span>
                            <span className="meta-value">{material.code || material.product_code}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">두께</span>
                            <span className="meta-value">{material.thickness || material.specs?.thickness || "5.0T"}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">규격</span>
                            <span className="meta-value">{material.specs?.size || material.size_text || material.spec}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">포장</span>
                            <span className="meta-value">{material.specs?.packing || material.package}</span>
                        </div>
                    </div>
                ) : ((material.brand === 'LX' || material.brand === 'LX하우시스') && material.category === '데코타일') ? (
                    <div className="card-meta">
                        <div className="card-meta-item">
                            <span className="meta-label">라인업</span>
                            <span className="meta-value">{material.line}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">시리즈</span>
                            <span className="meta-value">{material.series}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">두께</span>
                            <span className="meta-value">{material.thickness || material.specs?.thickness || "3.0T"}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">규격</span>
                            <span className="meta-value">{material.specs?.size || material.spec}</span>
                        </div>
                        <div className="card-meta-item">
                            <span className="meta-label">포장</span>
                            <span className="meta-value">{material.specs?.packing || material.package}</span>
                        </div>
                    </div>
                ) : (
                    <div className="card-meta">
                        {material.code && (
                            <div className="card-meta-item">
                                <span className="meta-label">코드</span>
                                <span className="meta-value">{material.code}</span>
                            </div>
                        )}
                        {((material.specs && (material.specs.thickness || material.specs.size || material.specs.packing)) || material.thickness) && (
                            <div className="card-meta-item">
                                <span className="meta-label">규격</span>
                                <span className="meta-value">
                                    {uniSpec ? [uniSpec.thickness, uniSpec.size, uniSpec.packing, uniSpec.area].join(' · ') : material.specs
                                        ? [material.specs.thickness, material.specs.size, material.specs.packing].filter(Boolean).join(' · ')
                                        : material.thickness}
                                </span>
                            </div>
                        )}
                    </div>
                ))}

                {!compact && <div className="card-price-row">
                    <div className="card-price-container" data-nosnippet="">
                        <span className="card-price">
                            {canDisplayPrice ? `${vatIncluded(registeredPrice).toLocaleString('ko-KR')}원 (부가세 포함)` : "가격문의"}
                        </span>
                        {canDisplayPrice && (
                            <span className="card-price-unit">
                                {`/${getProductUnit(material)}`}
                            </span>
                        )}
                    </div>
                    <span className="card-delivery-badge">
                        {uniSpec ? "동일 브랜드 50평 이상 무료배송" : isDecoTile(material) ? "50평(50박스) 이상 무료배송" : (material.category === '장판' ? "m 단위 절단" : "전문 배송")}
                    </span>

                </div>}

                {onShareToggle && <div className="catalog-action-row material-share-row">
                    <button type="button" className="catalog-view-btn" onClick={handleGoDetail} aria-label="상품 상세 보기">{compact ? "상세" : "상세 보기"} <span aria-hidden="true">↗</span></button>
                    <SamplebookToggle selected={shareSelected} onToggle={onShareToggle} compact={compact} />
                </div>}
                {!compact && canOrder && (
                    <div className="card-qty-selector" onClick={(e) => e.stopPropagation()}>
                        <div className="card-qty-stepper" role="group" aria-label="주문 수량">
                            <button type="button" aria-label="수량 감소" disabled={qty <= 1} onClick={() => setQty(n => Math.max(1, n - 1))}>−</button>
                            <output>{qty}박스</output>
                            <button type="button" aria-label="수량 증가" onClick={() => setQty(n => n + 1)}>+</button>
                        </div>
                        <button type="button" className="card-quote-link" onClick={handleInquiry}>견적문의</button>
                        {qty > 1 && <output className="card-qty-total" data-nosnippet="">
                            상품 합계 (부가세 포함) <strong>{(vatIncluded(supplyPrice) * qty).toLocaleString('ko-KR')}원</strong>
                        </output>}
                    </div>
                )}
                {!compact && <div className="card-actions">
                    {canOrder ? (
                        <>
                            <button type="button" className="btn-detail btn-cart-add" onClick={handleAddToCart}>
                                장바구니 담기
                            </button>
                            <button type="button" className="btn-quote card-buy" onClick={handleDirectBuy}>
                                바로구매
                            </button>
                        </>
                    ) : (
                        <button type="button" className="btn-quote" onClick={handleInquiry}>
                            {isSoldOut ? "입고 일정·견적문의" : "견적문의"}
                        </button>
                    )}
                </div>}
            </div>
        </div>
    );
};

// If this list slot is reused, remount so a stale response cannot reveal the prior product's photo.
const MemoizedMaterialCard = React.memo(function MaterialCardSlot(props) {
    const productKey = JSON.stringify([props.material?.id, getConstructionPreviewProductId(props.material)]);
    return <MaterialCard key={productKey} {...props} />;
});
export default MemoizedMaterialCard;


