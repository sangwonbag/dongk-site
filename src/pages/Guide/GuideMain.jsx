import { buyingGuides } from "../../data/buyingGuides";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { guideIndexMeta, GUIDE_HEADLINE, GUIDE_INTRO, GUIDE_SHORTCUTS } from "../../data/guideSeo.mjs";
import SEO from "../../components/seo/SEO";
import {
  GUIDE_ARTICLES,
  GUIDE_CATEGORIES,
  MAIN_FLOORING_TYPES,
  SPACE_RECOMMENDATIONS,
  ALL_GUIDE_FAQS
} from "../../data/guideData";
import { ChevronDown, ArrowRight, HelpCircle, Compass, Sparkles } from "lucide-react";
import "./Guide.css";
import { MARU_CATALOG_HUB, MARU_CATALOG_LABEL } from "../../utils/maruCatalogSeo";

export default function GuideMain() {
  const [activeTab, setActiveTab] = useState("all");
  const buying = buyingGuides.filter(g => activeTab === "all" || activeTab === g.categoryGroup);
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  return (
    <MainLayout className="guide-page">
      <div className="guide-container">
      <SEO {...guideIndexMeta(Object.values(GUIDE_ARTICLES))} />
      <header className="guide-intro">
        <h1>{GUIDE_HEADLINE}</h1>
        <p>{GUIDE_INTRO}</p>
      </header>
      <nav className="guide-shortcuts" aria-label="견적 전 자주 찾는 가이드">
        {GUIDE_SHORTCUTS.map(([label, slug, detail]) => (
          <Link key={slug} to={'/guide/' + slug}>
            <strong>{label} <ArrowRight size={16} /></strong><span>{detail}</span>
          </Link>
        ))}
      </nav>
      <div className="dk-guide-prompt">
        <div><strong>도면이나 품번이 없어도 견적을 받을 수 있어요.</strong>
        <p>자재만 필요한지, 철거와 시공도 필요한지 알려 주세요.</p></div>
        <Link className="guide-cta-btn" to="/estimate/request" state={{requestMemo: '바닥재 선택 및 견적 상담 요청'}}>무료 견적 문의 <ArrowRight size={16}/></Link>
      </div>

      <p><a href={MARU_CATALOG_HUB} className="guide-card-link">{MARU_CATALOG_LABEL} 보기 <ArrowRight size={16} /></a></p>

      <p><a className="guide-card-link" href="/knowledge">브랜드별 제품·규격 정보와 자재 수량 계산기 <ArrowRight size={16} /></a></p>
      {/* Category Tabs */}
      <div className="guide-category-tabs">
        {GUIDE_CATEGORIES.map(cat => (
          <button
            key={cat.id}
            className={`guide-tab-btn ${activeTab === cat.id ? "active" : ""}`}
            aria-pressed={activeTab === cat.id}
            onClick={() => setActiveTab(cat.id)}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {buying.length > 0 && (
        <section className="guide-section">
          <h2 className="guide-section-title">시공 사진과 자재별 주문 가이드</h2>
          <div className="guide-card-grid">
            {buying.map(g => (
              <div key={g.slug} className="guide-card">
                <h3 className="guide-card-title">{g.title}</h3>
                <p className="guide-card-tagline">{g.aiSummary}</p>
                <Link className="guide-card-link" to={`/guide/${g.slug}`}>{g.relatedCategory || "시공 비교"} 자세히 보기 <ArrowRight size={16} /></Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 1: 바닥재 종류 알아보기 */}
      {(activeTab === "all" || activeTab === "types" || activeTab === "price" || activeTab === "thickness") && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            <Compass size={22} style={{ color: "#c99c47" }} /> 바닥재 종류 알아보기
          </h2>
          <p className="guide-section-subtitle">
            자재 특성, 시공 방식, 사용감에 따라 달라지는 5대 대표 바닥재를 정리했습니다.
          </p>

          <div className="guide-card-grid">
            {MAIN_FLOORING_TYPES.map(item => (
              <div key={item.id} className="guide-card">
                <div className="guide-card-header">
                  {item.badge && <span className="guide-card-badge">{item.badge}</span>}
                  <h3 className="guide-card-title">{item.name}</h3>
                  <p className="guide-card-tagline">{item.tagline}</p>
                </div>
                <ul className="guide-card-features">
                  {item.features.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
                <Link to={item.link} className="guide-card-link">
                  상세 가이드 보기 <ArrowRight size={16} />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 2: 핵심 비교 가이드 */}
      {(activeTab === "all" || activeTab === "types") && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            <Sparkles size={22} style={{ color: "#c99c47" }} /> 가장 많이 궁금해하는 비교
          </h2>
          <p className="guide-section-subtitle">
            선택의 갈림길에서 고민되는 대표적인 바닥재 조합을 정밀 비교해 드립니다.
          </p>

          <div className="guide-card-grid">
            <div className="guide-card">
              <span className="guide-card-badge">시공 방식 비교</span>
              <h3 className="guide-card-title">장판 vs 데코타일</h3>
              <p className="guide-card-tagline">
                주문 단위, 이음선, 부분 교체와 비용 등 8가지 기준을 실제 시공 사진과 함께 비교하세요.
              </p>
              <Link to="/guide/vinyl-vs-decotile" className="guide-card-link">
                비교표 및 상세 가이드 보기 <ArrowRight size={16} />
              </Link>
            </div>

            <div className="guide-card">
              <span className="guide-card-badge">두께별 선택</span>
              <h3 className="guide-card-title">장판 두께별 차이 (1.8T ~ 5.0T)</h3>
              <p className="guide-card-tagline">
                원룸과 거실에 맞는 두께를 고르고 문턱 높이, 난방 적합 여부와 제품별 샘플을 확인하세요.
              </p>
              <Link to="/guide/vinyl-thickness" className="guide-card-link">
                두께 가이드 보기 <ArrowRight size={16} />
              </Link>
            </div>

            <div className="guide-card">
              <span className="guide-card-badge">견적 원리</span>
              <h3 className="guide-card-title">바닥재 가격 계산 방식</h3>
              <p className="guide-card-tagline">
                자재비, 필요 수량, 인건비, 부자재(본드/마감재), 철거비 합산 견적 구조
              </p>
              <Link to="/guide/flooring-price" className="guide-card-link">
                가격 산정 가이드 보기 <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Section 3: 공간별 바닥재 추천 */}
      {(activeTab === "all" || activeTab === "space") && (
        <section className="guide-section">
          <h2 className="guide-section-title">
            <Compass size={22} style={{ color: "#c99c47" }} /> 공간에 맞는 바닥재 찾기
          </h2>
          <p className="guide-section-subtitle">
            아파트, 상가, 사무실, 반려동물 가구 등 사용 공간의 환경에 맞는 맞춤 추천입니다.
          </p>

          <div className="guide-card-grid">
            {SPACE_RECOMMENDATIONS.map((space, idx) => (
              <div key={idx} className="guide-card">
                <h3 className="guide-card-title">{space.title}</h3>
                <p className="guide-card-tagline">{space.desc}</p>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "20px" }}>
                  {space.tags.map((t, ti) => (
                    <span
                      key={ti}
                      style={{
                        fontSize: "12px",
                        padding: "3px 8px",
                        background: "#f3f4f6",
                        borderRadius: "4px",
                        color: "#4b5563"
                      }}
                    >
                      #{t}
                    </span>
                  ))}
                </div>
                <Link to={space.link} className="guide-card-link">
                  추천 가이드 보기 <ArrowRight size={16} />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Section 5: FAQ 대량 아코디언 */}
      <section className="guide-section">
        <h2 className="guide-section-title">
          <HelpCircle size={22} style={{ color: "#c99c47" }} /> 자주 묻는 질문 (FAQ)
        </h2>
        <p className="guide-section-subtitle">
          바닥재 선택 및 시공 과정에서 고객분들이 가장 자주 물어보시는 Q&A 모음입니다.
        </p>

        <div className="guide-faq-list">
          {ALL_GUIDE_FAQS.map((faq, idx) => (
            <div
              key={idx}
              className={`guide-faq-item ${openFaqIndex === idx ? "open" : ""}`}
            >
              <button type="button" className="guide-faq-question" aria-expanded={openFaqIndex === idx} aria-controls={"guide-answer-" + idx} onClick={() => toggleFaq(idx)}>
                <span>Q. {faq.question}</span>
                <ChevronDown className="guide-faq-toggle-icon" />
              </button>
                  <div id={"guide-answer-" + idx} className="guide-faq-answer" hidden={openFaqIndex !== idx}>
                  <p style={{ marginTop: "12px", marginBottom: "8px" }}>{faq.answer}</p>
                  {faq.linkText && (
                    <Link to={faq.linkUrl} state={faq.linkUrl === "/estimate/request" ? {requestMemo: "바닥재 시공비 상담 요청"} : undefined} className="guide-faq-link">
                      {faq.linkText} →
                    </Link>
                  )}
                </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <div className="guide-cta-banner">
        <h2>우리 현장에 필요한 수량과 비용이 궁금하신가요?</h2>
        <p>
          현장 지역과 원하는 작업 범위를 남겨 주세요. 면적과 품번은 아는 만큼만 적으셔도 됩니다.
        </p>
        <Link to="/estimate/request" state={{requestMemo: "바닥재 선택 및 견적 상담 요청"}} className="guide-cta-btn">
          견적문의 접수하기 <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  </MainLayout>
);
}
