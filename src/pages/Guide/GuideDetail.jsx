import React, { useState, useEffect, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import SEO from "../../components/seo/SEO";
import { GUIDE_ARTICLES } from "../../data/guideData";
import { guideMeta } from "../../data/guideSeo.mjs";
import PackComparison from "./PackComparison";
import { fetchAllProducts } from "../../utils/supabaseFetcher";
import MaterialCard from "../../components/material/MaterialCard";
import { ChevronDown, ArrowRight, Calculator, HelpCircle, ChevronRight } from "lucide-react";
import "./Guide.css";
import { MARU_CATALOG_HUB, MARU_CATALOG_LABEL } from "../../utils/maruCatalogSeo";
import { calculateTileQuantity, calculateTileMaterialCost } from "../../utils/guideQuantity.mjs";
import "./WallpaperCalculator.js";
import { calculatorPresets, calculatorInquiry } from "../../data/guidePacks.mjs";
import { guideQuote, quoteArea } from "../../utils/quoteHandoff.mjs";

export default function GuideDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const article = Object.hasOwn(GUIDE_ARTICLES, slug) ? GUIDE_ARTICLES[slug] : null;
  const [packInput, setPackInput] = useState(null);
  const packArea = packInput?.slug === slug ? packInput.value : '';
  const topic = guideQuote(slug, article?.quoteTopic || article?.title);
  if (article?.packCodes && Number(packArea) >= 0.01) topic.areaPyeong = quoteArea(packArea);
  const [measurements, setMeasurements] = useState(null);
  const [wallpaper, setWallpaper] = useState(null);

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  // Calculator states
  const [calcPyung, setCalcPyung] = useState("20");
  const [boxArea, setBoxArea] = useState("3.34");
  const [waste, setWaste] = useState("5");
  const [preset, setPreset] = useState(null);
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
        setProducts([]);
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
              return c === targetNorm || (!c && n === targetNorm);
            };
            const found = categoryProducts.find(matcher) || (categoryTarget === "장판" && allowedProducts.find(matcher));
            if (found && !finalProducts.some(p => p.id === found.id)) {
              finalProducts.push(found);
            }
          }
        }

        // 3. Fill remaining slots prioritizing preferred brand (LX for 장판)
        if (!article.packCodes && finalProducts.length < 6) {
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
    setOpenFaqIndex(null);
    setMeasurements(null);
    setWallpaper(null);
    setCalcPyung("20");
    setBoxArea("3.34");
    setWaste("5");
    setUnitPrice("");
    setPreset(null);
  }, [slug]);

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  const isTileCalculator = article?.calculatorType === "decotile-quantity";
  const isWallpaperCalculator = article?.calculatorType === "wallpaper-quantity";
  const tile = useMemo(() => calculateTileQuantity(calcPyung, boxArea, waste), [calcPyung, boxArea, waste]);
  const useTileInputs = isTileCalculator && measurements === slug && tile;
  const calculatorQuote = isTileCalculator
    ? calculatorInquiry(useTileInputs ? calcPyung : '', boxArea, waste, preset, topic)
    : topic;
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
      <MainLayout className="guide-page">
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

  return (
    <MainLayout className="guide-page">
      <div className="guide-container">
      <SEO {...guideMeta(article)} />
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
        <h1>
          {article.title}
        </h1>
        <p className="guide-byline">동경바닥재{article.updated && <> · <time dateTime={article.updated}>{article.updated}</time> 수정</>}</p>
        {article.subtitle && (
          <p style={{ fontSize: "17px", color: "#4b5563", lineHeight: "1.6" }}>
            {article.subtitle}
          </p>
        )}
      </header>

      {article.aiSummary && <p className="guide-lead">{article.aiSummary}</p>}

      {article.packCodes && <PackComparison article={article} area={packArea} setArea={value => setPackInput({ slug, value })} />}
      {article.photos?.length > 0 && (
        <section className="guide-evidence" aria-label="실제 시공 사진">
          {article.photos.map(p => (
            <a key={p.src} href={p.href}>
              <img src={p.src} alt={p.alt} width="1200" height="900" loading="lazy" />
              <span><strong>{p.caption}</strong>현장 사진 {p.count}장 보기 <ArrowRight size={15} /></span>
            </a>
          ))}
        </section>
      )}

      {article.packCodes && <div className="dk-guide-prompt">
        <div><strong>아직 품번을 정하지 못하셨나요?</strong>
          <p>지역과 용도를 알려 주세요. 자재만 구매하거나 시공까지 함께 상담할 수 있어요.</p></div>
        <Link className="guide-cta-btn" to="/estimate/request" state={topic}>
          {slug === "commercial-flooring" ? "사무실 견적 받기" : "센스레이 견적 받기"} <ArrowRight size={16} />
        </Link>
      </div>}
      {slug === "tile-look-53603-ts5535m" && (
        <Link className="guide-calc-btn" to="/estimate/request" state={topic}>자재·시공 견적 문의</Link>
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
            <Calculator size={22} style={{ marginRight: "8px", verticalAlign: "middle" }} />
            {isTileCalculator ? "데코타일 계산기" : "맞춤 견적문의"}
          </h2>
          <p className="guide-calc-desc">
            {isTileCalculator ? "처음 보이는 20평은 예시입니다. 실제 평수를 직접 입력하면 계산한 수량으로 견적을 받을 수 있어요." : "현장에 맞는 자재·시공 조건을 확인하세요."}
          </p>

          {isTileCalculator && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }} className="guide-pack-presets" aria-label="박스 면적 예시">
              {calculatorPresets.map(option => (
                <button key={option.label} type="button" className="guide-tab-btn"
                  aria-pressed={option.code ? preset?.code === option.code : !preset && Number(boxArea) === option.coverage}
                  onClick={() => { setBoxArea(String(option.coverage)); setPreset(option.code ? option : null); }}>
                  {option.label} · {option.coverage}㎡
                </button>
              ))}
            </div>
          )}
          {isTileCalculator && <div className="guide-calc-form" style={{ flexWrap: "wrap", gap: "12px" }}>
            {calcFields.map(([id, label, value, update, min, max, step]) => <div key={id} className="guide-calc-field" style={{ minWidth: "140px", flex: "1 1 140px" }}>
              <label htmlFor={id}>{label}</label>
              <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(event) => { if (id === "calcPyung") setMeasurements(slug); if (id === "boxArea") setPreset(null); update(event.target.value); }} />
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
              <div style={{ fontSize: "13px", color: "#595959", marginTop: "8px" }}>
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
                    <th scope="col" key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {article.comparisonTable.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      ci === 0 ? <th scope="row" key={ci}>{cell}</th> : <td key={ci}>{cell}</td>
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
          {article.links.map(([label, to]) => <Link key={to} className="guide-card-link" to={to}
            reloadDocument={to.startsWith("/knowledge/")} state={to === "/estimate/request" ? quoteState : undefined}>
            {label} <ArrowRight size={16} /></Link>)}
        </nav>
      )}
      {/* Real Category Products Grid */}
      {article.relatedCategory && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            관련 {article.relatedCategory} 품번과 규격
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
              더 많은 {article.relatedCategory} 상품 보러가기 <ArrowRight size={16} />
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
                <button type="button" className="guide-faq-question" aria-expanded={openFaqIndex === idx} aria-controls={"guide-answer-" + idx} onClick={() => toggleFaq(idx)}>
                  <span>Q. {faq.question}</span>
                  <ChevronDown className="guide-faq-toggle-icon" />
                </button>
                  <div id={"guide-answer-" + idx} className="guide-faq-answer" hidden={openFaqIndex !== idx}>
                    <p style={{ marginTop: "12px", marginBottom: "8px" }}>{faq.answer}</p>
                    {faq.linkText && (
                      <Link to={faq.linkUrl} state={faq.linkUrl === "/estimate/request" ? quoteState : undefined} className="guide-faq-link">
                        {faq.linkText} →
                      </Link>
                    )}
                  </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CTA Banner */}
      <div className="guide-cta-banner">
        <h2>자재 구매와 시공 견적을 함께 상담하세요</h2>
        <p>
          로그인 없이 현장 지역과 연락처, 이름을 남기세요. 희망 품번이나 면적은 아는 만큼만 적으셔도 됩니다.
        </p>
        <Link to="/estimate/request" state={quoteState} className="guide-cta-btn">
          견적문의 접수하기 <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  </MainLayout>
);
}
