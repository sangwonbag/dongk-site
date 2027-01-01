import { vatIncluded } from "../../utils/vatIncluded.js";
import React, { useState, useMemo } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { ShoppingCart } from 'lucide-react';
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
import { isImportedCatalogProduct, importedProductFacts } from '../../utils/importedCatalog.mjs';


const isDirectPricingCategory = (product) => {
    if (!product) return false;
    // KCC 데코타일만 가격 노출 및 바로구매 지원
    return isKccDecotileProduct(product);
};

// Cache only verified published examples matched by product ID. No generic/incorrect room imagery.
const constructionPreviewCache = new Map();
const MaterialCard = ({ material: rawMaterial, priority = false, hidePrice = false, shareSelected, onShareToggle, compact = false }) => {
    const material = useMemo(() => isImportedCatalogProduct(rawMaterial) ? rawMaterial : enrichUniCatalogProduct(rawMaterial), [rawMaterial]);
    const isImported = isImportedCatalogProduct(material);
    const importedFacts = isImported ? importedProductFacts(material) : null;
    const uniSpec = isImported ? null : getUniCatalogSpec(material);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const currentQuery = (searchParams.get('q') || searchParams.get('search') || '').trim();
    const { addToCart, setPendingDirectOrder } = useEstimateCart();
    const { user: currentUser, openLoginModal } = useAuth();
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
        if (isImportedCatalogProduct(material)) return null;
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

    const parsePrice = (priceVal) => {
        if (priceVal === undefined || priceVal === null) return null;
        if (typeof priceVal === 'number') return priceVal;
        
        const cleanStr = String(priceVal).replace(/[^\d]/g, '');
        const parsed = parseInt(cleanStr, 10);
        return isNaN(parsed) ? null : parsed;
    };
    const registeredPrice = parsePrice(material.price) || (isPrivilegedViewer ? parsePrice(material.rawPrice) : 0) || 0;
    const canDisplayPrice = !hidePublicPrice && registeredPrice > 0 && (isPrivilegedViewer || !isNoxConsultingProduct(material));

    const handleInquiry = (e) => {
        if (e) e.stopPropagation();
        const price = isKccDeco ? (parsePrice(material.price) || 0) : 0;
        
        const cartItem = {
            id: selectedOption ? `${material.id}-${selectedOption.label}` : material.id,
            product_id: material.id,
            productId: material.id,
            brand: getComputedBrand(material),
            thickness: material.thickness || getNormalizedThickness(material),
            category: material.category || null,
            line: material.line || "",
            name: displayName || "",
            product_name: displayName || "",
            code: material.code || null,
            product_code: material.code || null,
            spec: selectedOption ? selectedOption.spec : (material.specs?.size || material.spec || "표준규격"),
            specs: selectedOption ? {
                thickness: selectedOption.thickness,
                size: selectedOption.spec,
                packing: selectedOption.package || ""
            } : (material.specs || null),
            packing: selectedOption ? (selectedOption.package || "") : (material.specs?.packing || material.package || "1박스 단위 판매"),
            price: price,
            unit_price: price,
            unit: getProductUnit(material),
            quantity: qty,
            amount: price * qty,
            selectedSize: selectedOption ? selectedOption.label : undefined,
            thumbnail: coverUrl || "/images/no-image.svg",
            image: coverUrl || "/images/no-image.svg"
        };

        navigate("/estimate/request", {
            state: { fromProduct: true, quoteItems: [cartItem] }
        });
    };

    const handleAddToCart = (e) => {
        e.stopPropagation();
        if (isSoldOut) {
            alert("본 자재는 현재 일시 품절 상태입니다. 견적문의를 이용해 주시기 바랍니다.");
            return;
        }
        if (!currentUser) {
            openLoginModal();
            return;
        }
        
        const price = isKccDeco ? (parsePrice(material.price) || 0) : 0;
        if (price <= 0) {
            alert("가격 확인이 필요한 자재입니다. 견적문의를 통해 문의해 주세요.");
            return;
        }

        const cartItem = {
            id: selectedOption ? `${material.id}-${selectedOption.label}` : material.id,
            product_id: material.id,
            productId: material.id,
            brand: getComputedBrand(material),
            thickness: material.thickness || getNormalizedThickness(material),
            category: material.category || null,
            line: material.line || "",
            name: displayName || "",
            product_name: displayName || "",
            code: material.code || null,
            product_code: material.code || null,
            spec: selectedOption ? selectedOption.spec : (material.specs?.size || material.spec || "표준규격"),
            specs: selectedOption ? {
                thickness: selectedOption.thickness,
                size: selectedOption.spec,
                packing: selectedOption.package || ""
            } : (material.specs || null),
            packing: selectedOption ? (selectedOption.package || "") : (material.specs?.packing || material.package || "1박스 단위 판매"),
            price: price,
            unit_price: price,
            unit: getProductUnit(material),
            quantity: qty,
            amount: price * qty,
            selectedSize: selectedOption ? selectedOption.label : undefined,
            thumbnail: coverUrl || "/images/no-image.svg",
            image: coverUrl || "/images/no-image.svg"
        };

        addToCart(cartItem);
    };

    const handleDirectBuy = (e) => {
        e.stopPropagation();
        if (isSoldOut) {
            alert("본 자재는 현재 일시 품절 상태입니다. 견적문의를 이용해 주시기 바랍니다.");
            return;
        }
        const price = isKccDeco ? (parsePrice(material.price) || 0) : 0;
        if (price <= 0) {
            if (!currentUser?.isLoggedIn) { openLoginModal(); return; }
            alert("가격 확인이 필요한 자재입니다. 견적문의를 통해 문의해 주세요.");
            return;
        }

        const cartItem = {
            id: selectedOption ? `${material.id}-${selectedOption.label}` : material.id,
            product_id: material.id,
            productId: material.id,
            brand: getComputedBrand(material),
            thickness: material.thickness || getNormalizedThickness(material),
            category: material.category || null,
            line: material.line || "",
            name: displayName || "",
            product_name: displayName || "",
            code: material.code || null,
            product_code: material.code || null,
            spec: selectedOption ? selectedOption.spec : (material.specs?.size || material.spec || "표준규격"),
            specs: selectedOption ? {
                thickness: selectedOption.thickness,
                size: selectedOption.spec,
                packing: selectedOption.package || ""
            } : (material.specs || null),
            packing: selectedOption ? (selectedOption.package || "") : (material.specs?.packing || material.package || "1박스 단위 판매"),
            price: price,
            unit_price: price,
            unit: getProductUnit(material),
            quantity: qty,
            amount: price * qty,
            selectedSize: selectedOption ? selectedOption.label : undefined,
            thumbnail: coverUrl || "/images/no-image.svg",
            image: coverUrl || "/images/no-image.svg"
        };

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

    const handleGoDetail = (e) => {
        if (e) e.stopPropagation();
        if (window.matchMedia("(max-width: 767.98px)").matches) {
            sessionStorage.removeItem("materialsScrollY");
        } else {
            sessionStorage.setItem("materialsScrollY", window.scrollY.toString());
        }
        // Also save current path+query so "Back to list" in detail view works exactly
        sessionStorage.setItem("materialsLastUrl", window.location.pathname + window.location.search);
        navigate(`/materials/${material.id}`, { state: { initialProduct: material } });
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
                state={{ initialProduct: material }} 
                className="card-thumb" 
                onClick={handleGoDetail}
            >
                <ProductImage
                    product={material}
                    src={coverUrl}
                    candidates={imageCandidates}
                    alt={displayName || material.code}
                    className="material-thumb"
                    fit={material.category === "부자재" ? "contain" : "cover"}
                    priority={priority}
                    sizes={compact
                        ? "(max-width: 679px) calc((100vw - 56px) / 2), 200px"
                        : "(max-width: 679px) calc(100vw - 48px), (max-width: 768px) calc((100vw - 62px) / 2), 300px"}
                    widths={[256, 384, 640, 828]}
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
                    state={{ initialProduct: material }} 
                    className="card-name" 
                    onClick={handleGoDetail} 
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
                
                {!compact && (isImported ? (
                    <div className="card-meta">
                        {[["코드", importedFacts.code], ["두께", importedFacts.thickness], ["규격", importedFacts.size]].map(([label, value]) => (
                            <div className="card-meta-item" key={label}><span className="meta-label">{label}</span><span className="meta-value">{value}</span></div>
                        ))}
                    </div>
                ) : ((material.brand === 'KCC' || material.brand === 'KCC글라스' || (material.brand && material.brand.includes('KCC'))) && material.category === '데코타일' ? (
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
                )))}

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
                        {isImported ? "배송 조건 문의" : uniSpec ? "동일 브랜드 50평 이상 무료배송" : isDecoTile(material) ? "50평(50박스) 이상 무료배송" : (material.category === '장판' ? "m 단위 절단" : "전문 배송")}
                    </span>

                </div>}

                {!compact && isDirectPricingCategory(material) && material.category === '부자재' && (
                    <div className="card-qty-selector" onClick={(e) => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', padding: '4px 8px', border: '1px solid #E6E2D8', borderRadius: '4px', background: '#FAF8F2' }}>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-light-gray)' }}>수량 선택</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button 
                                type="button" 
                                onClick={(e) => { e.stopPropagation(); setQty(Math.max(1, qty - 1)); }}
                                style={{ width: '24px', height: '24px', border: '1px solid #E6E2D8', background: '#fff', cursor: 'pointer', borderRadius: '3px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}
                            >
                                -
                            </button>
                            <span style={{ minWidth: '20px', textAlign: 'center', fontSize: '13px', fontWeight: '700' }}>{qty}</span>
                            <button 
                                type="button" 
                                onClick={(e) => { e.stopPropagation(); setQty(qty + 1); }}
                                style={{ width: '24px', height: '24px', border: '1px solid #E6E2D8', background: '#fff', cursor: 'pointer', borderRadius: '3px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}
                            >
                                +
                            </button>
                        </div>
                    </div>
                )}

                {onShareToggle && <div className="catalog-action-row material-share-row">
                    <button type="button" className="catalog-view-btn" onClick={handleGoDetail} aria-label={compact ? "상품 상세 보기" : undefined}>{compact ? "상세" : "상품 상세 보기"} <span aria-hidden="true">↗</span></button>
                    <SamplebookToggle selected={shareSelected} onToggle={onShareToggle} compact={compact} />
                </div>}
                {!compact && <div className="card-actions">
                    {isSoldOut ? (
                        <>
                            <button 
                                type="button" 
                                className="btn-detail btn-sold-out-card" 
                                disabled 
                                title="현재 본 제품은 공급사 사정으로 일시 품절 상태입니다."
                                onClick={(e) => {
                                    e.stopPropagation();
                                    alert("본 자재는 현재 일시 품절 상태입니다. 견적문의를 이용해 주시기 바랍니다.");
                                }}
                            >
                                일시 품절
                            </button>
                            <button type="button" className="btn-quote" onClick={handleInquiry}>
                                견적문의
                            </button>
                        </>
                    ) : isDirectPricingCategory(material) ? (
                        <>
                            <button className="btn-detail btn-cart-add" onClick={handleAddToCart}>
                                장바구니 담기
                            </button>
                            <button className="btn-quote" onClick={handleDirectBuy} style={{ backgroundColor: 'var(--point-orange)', borderColor: 'var(--point-orange)', color: '#fff' }}>
                                바로구매
                            </button>
                        </>
                    ) : (
                        <button className="btn-quote" onClick={handleInquiry} style={{ width: '100%' }}>
                            견적문의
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


