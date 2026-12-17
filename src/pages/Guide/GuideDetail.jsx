import React, { useState, useEffect, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import SEO from "../../components/seo/SEO";
import { GUIDE_ARTICLES } from "../../data/guideData";
import { fetchAllProducts } from "../../utils/supabaseFetcher";
import MaterialCard from "../../components/material/MaterialCard";
import { ChevronDown, ArrowRight, Sparkles, Calculator, HelpCircle, ChevronRight } from "lucide-react";
import "./Guide.css";
import { MARU_CATALOG_HUB, MARU_CATALOG_LABEL } from "../../utils/maruCatalogSeo";
import { calculateTileQuantity, calculateWallpaperQuantity } from "../../utils/guideQuantity.mjs";

export default function GuideDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const article = GUIDE_ARTICLES[slug];

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  // Calculator states
  const [calcPyung, setCalcPyung] = useState("20");
  const [boxArea, setBoxArea] = useState("3.34");
  const [waste, setWaste] = useState("5");
  const [wallLength, setWallLength] = useState("14");
  const [rollWidth, setRollWidth] = useState("1.06");
  const [rollLength, setRollLength] = useState("15.6");
  const [cutLength, setCutLength] = useState("2.4");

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

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  const isTileCalculator = article?.calculatorType === "decotile-quantity";
  const isWallpaperCalculator = article?.calculatorType === "wallpaper-quantity";
  const tile = useMemo(() => calculateTileQuantity(calcPyung, boxArea, waste), [calcPyung, boxArea, waste]);
  const wallpaper = useMemo(() => calculateWallpaperQuantity(wallLength, rollWidth, rollLength, cutLength), [wallLength, rollWidth, rollLength, cutLength]);
  const calcResult = isTileCalculator
    ? tile && { boxText: `약 ${tile.boxes}박스`, tip: `실면적 ${tile.netArea.toFixed(2)}㎡ · 로스 포함 ${tile.orderArea.toFixed(2)}㎡. 제품 표기 면적과 재단 조건을 확인하세요.` }
    : isWallpaperCalculator
      ? wallpaper && { boxText: `약 ${wallpaper.rolls}롤 (${wallpaper.strips}폭)`, tip: `한 롤당 ${wallpaper.stripsPerRoll}폭. 무늬 맞춤, 모서리와 문·창 주변의 재단량을 반영해 실측 후 확정하세요.` }
      : { boxText: "현장에 맞는 자재·시공 조건을 상담으로 확인할 수 있습니다.", tip: "제품과 현장 조건에 따라 금액이 달라집니다." };
  const calcFields = isWallpaperCalculator ? [
    ["wallLength", "도배할 벽 길이 합계 (m)", wallLength, setWallLength, .01, 10000, .01],
    ["rollWidth", "롤 폭 (m)", rollWidth, setRollWidth, .01, 10, .01],
    ["rollLength", "롤 길이 (m)", rollLength, setRollLength, .01, 1000, .01],
    ["cutLength", "한 폭 재단 길이 (m, 여유·무늬 포함)", cutLength, setCutLength, .01, 100, .01]
  ] : [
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

      {/* GEO / AI Direct Answer Box */}
      {article.aiSummary && (
        <div className="ai-summary-box">
          <div className="ai-summary-header">
            <Sparkles size={16} /> GEO / AI 핵심 답변
          </div>
          <div className="ai-summary-text">{article.aiSummary}</div>
        </div>
      )}

      {/* Comparison Matrix Table */}
      {article.comparisonTable && (
        <section className="guide-section">
          <h2 className="guide-section-title">비교 요약표</h2>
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
      {article.calculatorType && (
        <section className="guide-calc-widget">
          <h2 className="guide-calc-header">
            <Calculator size={22} inline style={{ marginRight: "8px", verticalAlign: "middle" }} />
            {isTileCalculator ? "데코타일 필요 박스 수 계산기" : isWallpaperCalculator ? "벽지 폭수·롤수 계산기" : "맞춤 견적문의"}
          </h2>
          <p className="guide-calc-desc">
            {isWallpaperCalculator ? "실측 벽 길이와 제품의 롤 규격, 여유와 무늬를 포함한 재단 길이를 입력하세요. 천장 시공분은 별도로 계산하세요." : "제품별 박스 면적과 로스율을 입력해 필요 자재 수량을 확인하세요."}
          </p>

          {isWallpaperCalculator && <div className="guide-calc-form" style={{ gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="guide-tab-btn" onClick={() => { setRollWidth("1.06"); setRollLength("15.6"); }}>실크 예시 1.06 × 15.6m</button>
            <button type="button" className="guide-tab-btn" onClick={() => { setRollWidth("0.53"); setRollLength("12.5"); }}>합지 예시 0.53 × 12.5m</button>
          </div>}
          {(isTileCalculator || isWallpaperCalculator) && <div className="guide-calc-form" style={{ flexWrap: "wrap", gap: "12px" }}>
            {calcFields.map(([id, label, value, update, min, max, step]) => <div key={id} className="guide-calc-field" style={{ minWidth: "140px", flex: "1 1 140px" }}>
              <label htmlFor={id}>{label}</label>
              <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(event) => update(event.target.value)} />
            </div>)}
          </div>}

          <div className="guide-calc-result">
            <div>
              <div className="guide-result-value">{calcResult?.boxText || "유효한 규격과 수량을 입력해 주세요."}</div>
              <div style={{ fontSize: "15px", color: "#374151", marginTop: "6px" }}>
                개별 상품 가격 및 시공비는 공개하지 않으며 상담 후 안내합니다.
              </div>
              <div style={{ fontSize: "12px", color: "#9ca3af", marginTop: "8px" }}>
                {calcResult?.tip || (isWallpaperCalculator ? "재단 길이는 롤 길이보다 길 수 없습니다." : "면적은 0보다 커야 하며 로스율은 0~100%입니다.")}
              </div>
            </div>
            <button className="guide-calc-btn" onClick={() => navigate("/estimate/request")}>
              실제 맞춤 견적문의 접수하기 <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* Real Category Products Grid */}
      {article.relatedCategory && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            현재 판매 중인 추천 {article.relatedCategory} 상품
          </h2>
          <p className="guide-section-subtitle">
            동경바닥재에서 즉시 주문 및 시공 신청이 가능한 실제 {article.relatedCategory} 제품들입니다.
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
        <Link to="/estimate/request" className="guide-cta-btn">
          견적문의 접수하기 <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  </MainLayout>
);
}
