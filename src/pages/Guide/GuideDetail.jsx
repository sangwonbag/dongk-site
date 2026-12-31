import React, { useState, useEffect, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import SEO from "../../components/seo/SEO";
import { GUIDE_ARTICLES } from "../../data/guideData";
import { COMMERCIAL_PRODUCT_LINKS } from "../../data/quoteSearchSeo.mjs";
import { fetchAllProducts } from "../../utils/supabaseFetcher";
import MaterialCard from "../../components/material/MaterialCard";
import { ChevronDown, ArrowRight, Sparkles, Calculator, HelpCircle, ChevronRight } from "lucide-react";
import "./Guide.css";
import { MARU_CATALOG_HUB, MARU_CATALOG_LABEL } from "../../utils/maruCatalogSeo";
import { calculateTileQuantity, calculateTileMaterialCost } from "../../utils/guideQuantity.mjs";
import "./WallpaperCalculator.js";
import { guideQuote, tileQuote } from "../../utils/quoteHandoff.mjs";

export default function GuideDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const article = GUIDE_ARTICLES[slug];
  const topic = guideQuote(slug);
  const [measurements, setMeasurements] = useState(null);
  const [wallpaper, setWallpaper] = useState(null);

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  // Calculator states
  const [calcPyung, setCalcPyung] = useState("20");
  const [boxArea, setBoxArea] = useState("3.34");
  const [waste, setWaste] = useState("5");
  const [unitPrice, setUnitPrice] = useState("");

  useEffect(() => {
    let isMounted = true;
    async function loadCategoryProducts() {
      if (!article || !article.relatedCategory) {
        setLoadingProducts(false);
        return;
      }
      try {
        setLoadingProducts(true);
        const all = await fetchAllProducts();
        const categoryTarget = article.relatedCategory;
        const preferredBrand = article.preferredBrand || (categoryTarget === "장판" ? "LX" : null);
        const recommendedCodes = Array.isArray(article.recommendedCodes) ? article.recommendedCodes : [];

        // 1. Strict filter: Exclude Hyundai from guide recommendations as requested
        const allowedProducts = all.filter(p => {
          const b = (p.brand || '').toLowerCase();
          return !b.includes('현대');
        });
        const categoryProducts = allowedProducts.filter(p => {
          if (!p.category) return false;
          if (categoryTarget === "마루" || categoryTarget === "강마루") {
            return p.category.includes("마루") || p.category.includes("강마루");
          }
          return p.category.includes(categoryTarget);
        });

        let finalProducts = [];

        // 2. Pick explicitly curated products by code (supports cross-category picks like 동신 차음/하우스 in apartment guide)
        if (recommendedCodes.length > 0) {
          const norm = (val) => String(val || '').replace(/\s+/g, '').toUpperCase();
          for (const code of recommendedCodes) {
            const targetNorm = norm(code);
            const matcher = (p) => {
              const c = norm(p.product_code || p.code || '');
              const n = norm(p.name || '');
              return c === targetNorm || c.includes(targetNorm) || n.includes(targetNorm);
            };
            const found = categoryProducts.find(matcher) || allowedProducts.find(matcher);
            if (found && !finalProducts.some(p => p.id === found.id)) {
              finalProducts.push(found);
            }
          }
        }

        // 3. Fill remaining slots prioritizing preferred brand (LX for 장판)
        if (finalProducts.length < 6) {
          const existingIds = new Set(finalProducts.map(p => p.id));
          const remaining = categoryProducts.filter(p => !existingIds.has(p.id));

          remaining.sort((a, b) => {
            const brandA = (a.brand || '').toLowerCase();
            const brandB = (b.brand || '').toLowerCase();
            const isPreferredA = preferredBrand ? (brandA.includes(preferredBrand.toLowerCase()) || (preferredBrand === 'LX' && brandA.includes('하우시스'))) : false;
            const isPreferredB = preferredBrand ? (brandB.includes(preferredBrand.toLowerCase()) || (preferredBrand === 'LX' && brandB.includes('하우시스'))) : false;

            if (isPreferredA && !isPreferredB) return -1;
            if (!isPreferredA && isPreferredB) return 1;
            return 0;
          });

          finalProducts = finalProducts.concat(remaining.slice(0, 6 - finalProducts.length));
        }

        if (isMounted) {
          setProducts(finalProducts);
          setLoadingProducts(false);
        }
      } catch (err) {
        console.error("Failed to fetch category products for guide:", err);
        if (isMounted) setLoadingProducts(false);
      }
    }
    loadCategoryProducts();
    return () => {
      isMounted = false;
    };
  }, [article, slug]);

  useEffect(() => {
    setMeasurements(null);
    setWallpaper(null);
    setCalcPyung("20");
    setBoxArea("3.34");
    setWaste("5");
    setUnitPrice("");
  }, [slug]);

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  const isTileCalculator = article?.calculatorType === "decotile-quantity";
  const isWallpaperCalculator = article?.calculatorType === "wallpaper-quantity";
  const tile = useMemo(() => calculateTileQuantity(calcPyung, boxArea, waste), [calcPyung, boxArea, waste]);
  const useTileInputs = isTileCalculator && measurements === slug && tile;
  const calculatorQuote = useTileInputs ? tileQuote(calcPyung, boxArea, waste).state : topic;
  const quoteState = isWallpaperCalculator && wallpaper ? wallpaper : calculatorQuote;
  const tileMaterialCost = tile ? calculateTileMaterialCost(tile.boxes, unitPrice) : null;
  const calcResult = isTileCalculator
    ? tile && { boxText: `약 ${tile.boxes}박스`, tip: `실면적 ${tile.netArea.toFixed(2)}㎡ · 로스 포함 ${tile.orderArea.toFixed(2)}㎡ · 1박스 약 ${(Number(boxArea) / 3.305785).toFixed(2)}평. 제품 표기 면적과 재단 조건을 확인하세요.` }
    : { boxText: "현장에 맞는 자재·시공 조건을 상담으로 확인할 수 있습니다.", tip: "제품과 현장 조건에 따라 금액이 달라집니다." };
  const calcFields = [
    ["calcPyung", "실제 시공 면적 (평)", calcPyung, setCalcPyung, .01, 100000, .01],
    ["boxArea", "박스당 면적 (㎡)", boxArea, setBoxArea, .01, 100, .01],
    ["waste", "재단 로스율 (%)", waste, setWaste, 0, 100, .1]
  ];

  if (!article) {
    return (
      <MainLayout>
        <div className="guide-container" style={{ textAlign: "center", padding: "80px 20px" }}>
          <h2>찾으시는 바닥재 가이드가 존재하지 않습니다.</h2>
          <p style={{ marginTop: "12px", color: "#6b7280" }}>
            요청하신 경로의 가이드 페이지가 없거나 삭제되었습니다.
          </p>
          <Link to="/guide" className="guide-cta-btn" style={{ marginTop: "24px" }}>
            바닥재 가이드 메인으로 이동
          </Link>
        </div>
      </MainLayout>
    );
  }

  const jsonLdSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "itemListElement": article.breadcrumb.map((b, i) => ({
          "@type": "ListItem",
          "position": i + 1,
          "name": b.label,
          "item": b.link ? `https://dkfloor.co.kr${b.link}` : `https://dkfloor.co.kr/guide/${article.slug}`
        }))
      },
      {
        "@type": "Article",
        "headline": article.title,
        ...(article.photos?.length ? { image: article.photos.map(p => 'https://dkfloor.co.kr' + p.src) } : {}),
        "description": article.metaDescription,
        "author": {
          "@type": "Organization",
          "name": "동경바닥재"
        }
      }
    ]
  };

  return (
    <MainLayout>
      <div className="guide-container">
      <SEO
        title={article.metaTitle || `${article.title} | 동경바닥재`}
        description={article.metaDescription}
        canonical={`https://dkfloor.co.kr/guide/${article.slug}`}
        ogImage={article.photos?.length ? "https://dkfloor.co.kr" + article.photos[0].src : undefined}
        ogType={article.photos?.length ? "article" : undefined}
        jsonLd={jsonLdSchema}
      />

      {/* Breadcrumb */}
      <nav className="guide-breadcrumb">
        {article.breadcrumb.map((b, i) => (
          <React.Fragment key={i}>
            {i > 0 && <ChevronRight size={14} />}
            {b.link ? <Link to={b.link}>{b.label}</Link> : <span>{b.label}</span>}
          </React.Fragment>
        ))}
      </nav>

      {/* Article Header */}
      <header style={{ marginBottom: "36px" }}>
        <h1 style={{ fontSize: "32px", fontWeight: "800", color: "#111827", marginBottom: "12px", lineHeight: "1.3" }}>
          {article.title}
        </h1>
        {article.subtitle && (
          <p style={{ fontSize: "17px", color: "#4b5563", lineHeight: "1.6" }}>
            {article.subtitle}
          </p>
        )}
      </header>

      {article.slug === 'commercial-flooring' && (
        <section className="guide-section">
          <Link to="/estimate/request" state={quoteState} className="guide-cta-btn">무료 견적 신청하기 <ArrowRight size={16} /></Link>
          <p>제품 규격·품번 확인: {COMMERCIAL_PRODUCT_LINKS.map(({path,label}, i) => (
            <React.Fragment key={path}>{i > 0 && ' · '}<Link to={path}>{label}</Link></React.Fragment>
          ))}</p>
        </section>
      )}

      {/* GEO / AI Direct Answer Box */}
      {article.photos?.length > 0 ? (
        <section aria-label="시공 사진 비교" style={{marginBottom: 36, wordBreak: "keep-all", overflowWrap: "anywhere"}}>
          <p style={{fontSize: 17, lineHeight: 1.7, margin: "0 0 20px"}}>{article.aiSummary}</p>
          <div style={{display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 270px), 1fr))", gap: 20}}>
            {article.photos.map(p => (
              <a key={p.src} href={p.href} style={{display: "block", color: "#232629", textDecoration: "none"}}>
                <img src={p.src} alt={p.alt} width="1200" height="900" style={{display: "block", width: "100%", height: "auto", borderRadius: 10}} />
                <strong style={{display: "block", marginTop: 10, lineHeight: 1.5}}>{p.caption}</strong>
                <span style={{display: "inline-flex", alignItems: "center", gap: 6, marginTop: 6, color: "#76531b"}}>현장 사진 {p.count}장 보기 <ArrowRight size={16} /></span>
              </a>
            ))}
          </div>
          <Link to="/estimate/request" state={quoteState} style={{display: "inline-flex", alignItems: "center", gap: 10, padding: "13px 20px", marginTop: 24, borderRadius: 8, color: "#fff", background: "#25272a", fontWeight: 700, textDecoration: "none"}}>자재·시공 견적 문의 <ArrowRight size={16} /></Link>
        </section>
      ) : article.aiSummary && (
        <div className="ai-summary-box">
          <div className="ai-summary-header">
            <Sparkles size={16} /> GEO / AI 핵심 답변
          </div>
          <div className="ai-summary-text">{article.aiSummary}</div>
        </div>
      )}

      {["vinyl-thickness", "vinyl-vs-decotile"].includes(slug) && (
        <section className="dk-guide-prompt">
          <div>
            <strong>{slug === "vinyl-thickness" ? "우리 집에 맞는 장판 두께가 궁금하세요?" : "같은 면적에 장판과 데코타일, 비용은 얼마나 다를까요?"}</strong>
            <p>평수나 품번을 몰라도 로그인 없이 상담을 신청할 수 있어요.</p>
          </div>
          <Link className="guide-cta-btn" to="/estimate/request" state={topic}>
            {slug === "vinyl-thickness" ? "장판 두께별 견적 받기" : "두 자재 비교 견적 받기"} <ArrowRight size={16} />
          </Link>
        </section>
      )}

      {isWallpaperCalculator && <>
        <dk-wallpaper onwallquote={event => setWallpaper(event.detail)} />
        <Link className="guide-cta-btn" to="/estimate/request" state={quoteState}>
          {wallpaper ? "계산한 수량으로 벽지 견적 받기" : "벽지 수량 상담하기"} <ArrowRight size={16} />
        </Link>
      </>}

      {article.calculatorType && !isWallpaperCalculator && (
        <section className="guide-calc-widget">
          <h2 className="guide-calc-header">
            <Calculator size={22} inline style={{ marginRight: "8px", verticalAlign: "middle" }} />
            {isTileCalculator ? "데코타일 계산기" : "맞춤 견적문의"}
          </h2>
          <p className="guide-calc-desc">
            {isTileCalculator ? "시공 평수, 박스 면적과 로스율을 입력해 필요한 박스 수를 계산하세요." : "현장에 맞는 자재·시공 조건을 확인하세요."}
          </p>

          {isTileCalculator && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }} aria-label="박스 면적 예시">
              {[["457각 16장 · 3.34㎡", "3.34"], ["600각 9장 · 3.24㎡", "3.24"], ["센스레이 예시 · 2.51㎡", "2.51"]].map(([label, area]) => (
                <button key={area} type="button" aria-pressed={boxArea === area} onClick={() => setBoxArea(area)} className="guide-tab-btn">{label}</button>
              ))}
            </div>
          )}
          {isTileCalculator && <div className="guide-calc-form" style={{ flexWrap: "wrap", gap: "12px" }}>
            {calcFields.map(([id, label, value, update, min, max, step]) => <div key={id} className="guide-calc-field" style={{ minWidth: "140px", flex: "1 1 140px" }}>
              <label htmlFor={id}>{label}</label>
              <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(event) => { if (id === "calcPyung") setMeasurements(slug); update(event.target.value); }} />
            </div>)}
            <div className="guide-calc-field" style={{ minWidth: "140px", flex: "1 1 140px" }}>
              <label htmlFor="tile-unit-price">박스 단가 직접 입력 (원, 선택)</label>
              <input id="tile-unit-price" type="number" inputMode="numeric" min="1" max="100000000" step="1" value={unitPrice} onChange={e => setUnitPrice(e.target.value)} placeholder="단가를 알고 있는 경우" />
            </div>
          </div>}

          <div className="guide-calc-result">
            <div>
              <div className="guide-result-value">{calcResult?.boxText || "유효한 규격과 수량을 입력해 주세요."}</div>
              <div style={{ fontSize: "15px", color: "#374151", marginTop: "6px" }}>
                {isTileCalculator && tileMaterialCost !== null ? <>입력한 단가 기준 예상 자재비: <strong>{tileMaterialCost.toLocaleString("ko-KR")}원</strong></> : "실제 상품별 가격과 시공비는 제품 및 상담에서 확인하세요."}
                {isTileCalculator && unitPrice && tile && tileMaterialCost === null && <p role="status">박스 단가는 1원 이상 1억원 이하의 정수로 입력하세요.</p>}
                {isTileCalculator && <p style={{ fontSize: "12px" }}>직접 입력한 단가의 계산값이며 실제 판매가격·배송·부자재·철거·시공비는 포함하지 않습니다.</p>}
              </div>
              <div style={{ fontSize: "12px", color: "#9ca3af", marginTop: "8px" }}>
                {calcResult?.tip || "면적은 0보다 커야 하며 로스율은 0~100%입니다."}
              </div>
            </div>
            {isTileCalculator && <Link className="guide-card-link" to="/materials?category=데코타일">데코타일 제품 선택 <ArrowRight size={16} /></Link>}
            <button className="guide-calc-btn" onClick={() => navigate("/estimate/request", { state: quoteState })}>
              {useTileInputs ? `예상 ${tile.boxes}박스 견적 받기` : "무료 견적 문의하기"} <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}


      {/* Comparison Matrix Table */}
      {article.comparisonTable && (
        <section className="guide-section">
          <h2 className="guide-section-title">비교 요약표</h2>
          {article.comparisonTable.note && (
            <p style={{ fontSize: "14px", lineHeight: "1.7", color: "#4b5563", margin: "0 0 12px" }}>{article.comparisonTable.note}</p>
          )}
          <div className="guide-table-wrapper">
            <table className="guide-table">
              <thead>
                <tr>
                  {article.comparisonTable.headers.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {article.comparisonTable.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} style={{ fontWeight: ci === 0 ? "700" : "normal" }}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sections & Details */}
      {article.sections &&
        article.sections.map((sec, idx) => (
          <section key={idx} className="guide-section">
            <h2 className="guide-section-title">{sec.heading}</h2>
            <div
              style={{
                fontSize: "16px",
                lineHeight: "1.8",
                color: "#374151",
                whiteSpace: "pre-line",
                marginBottom: "16px"
              }}
            >
              {sec.content}
            </div>
            {sec.bullets && (
              <ul className="guide-card-features" style={{ background: "#fafafa", padding: "16px", borderRadius: "12px" }}>
                {sec.bullets.map((b, bi) => (
                  <li key={bi}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

      {article.slug === "wood-floor-comparison" && (
        <p><a href={MARU_CATALOG_HUB} className="guide-card-link">{MARU_CATALOG_LABEL} 보기 <ArrowRight size={16} /></a></p>
      )}
      {/* Calculator Widget */}
      {article.links && (
        <nav aria-label="관련 자재와 가이드" style={{display: "flex", flexWrap: "wrap", gap: "16px", marginBottom: "32px"}}>
          {article.links.map(([label, to]) => <Link key={to} className="guide-card-link" to={to}>{label} <ArrowRight size={16} /></Link>)}
        </nav>
      )}
      {/* Real Category Products Grid */}
      {article.relatedCategory && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            현재 판매 중인 추천 {article.relatedCategory} 상품
          </h2>
          <p className="guide-section-subtitle">
            제품을 선택해 규격과 품번을 확인하고 자재만 또는 시공 포함 견적을 요청하세요.
          </p>

          {loadingProducts ? (
            <div style={{ padding: "32px", textAlign: "center", color: "#9ca3af" }}>
              관련 상품을 불러오는 중입니다...
            </div>
          ) : products.length > 0 ? (
            <div className="guide-products-grid">
              {products.map(product => (
                <MaterialCard key={product.id} material={product} hidePrice />
              ))}
            </div>
          ) : (
            <div style={{ padding: "24px", background: "#f9fafb", borderRadius: "12px", color: "#6b7280" }}>
              현재 추천 {article.relatedCategory} 상품이 준비 중입니다. 전체 자재찾기에서 둘러보세요.
            </div>
          )}

          <div style={{ textAlign: "center", marginTop: "16px" }}>
            <Link
              to={`/materials?category=${encodeURIComponent(article.relatedCategory)}`}
              className="guide-card-link"
              style={{ fontSize: "15px" }}
            >
              더많은 {article.relatedCategory} 상품 보러가기 <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      )}

      {/* Article FAQs */}
      {article.faqs && article.faqs.length > 0 && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            <HelpCircle size={20} style={{ color: "#c99c47" }} /> 관련 자주 묻는 질문
          </h2>
          <div className="guide-faq-list">
            {article.faqs.map((faq, idx) => (
              <div key={idx} className={`guide-faq-item ${openFaqIndex === idx ? "open" : ""}`}>
                <div className="guide-faq-question" onClick={() => toggleFaq(idx)}>
                  <span>Q. {faq.question}</span>
                  <ChevronDown className="guide-faq-toggle-icon" />
                </div>
                {openFaqIndex === idx && (
                  <div className="guide-faq-answer">
                    <p style={{ marginTop: "12px", marginBottom: "8px" }}>{faq.answer}</p>
                    {faq.linkText && (
                      <Link to={faq.linkUrl} className="guide-faq-link">
                        👉 {faq.linkText}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CTA Banner */}
      <div className="guide-cta-banner">
        <h2>실제 내 공간 시공 비용이 궁금하신가요?</h2>
        <p>
          견적문의 페이지에 평수와 자재를 입력하시면 시공 부자재 포함 맞춤 견적을 상세히 안내해 드립니다.
        </p>
        <Link to="/estimate/request" state={quoteState} className="guide-cta-btn">
          견적문의 접수하기 <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  </MainLayout>
);
}
