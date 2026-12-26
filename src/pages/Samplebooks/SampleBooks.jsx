import React, { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { sampleBooks } from "../../data/samplebooks.db";
import { SAMPLEBOOK_SEO_TITLE, SAMPLEBOOK_SEO_DESCRIPTION } from "../../data/buyingGuides";
import { supabase } from "../../lib/supabaseClient";
import { getComputedBrand } from "../../utils/brandUtils";
import { getSampleBookTarget, openCatalogWindow } from "../../utils/samplebookResolver";
import SampleBookViewer from "../../components/samplebook/SampleBookViewer";
import SampleBookCard from "../../components/samplebook/SampleBookCard";
import { sortBrandsByPriority, compareSampleBookPriority, getDisplayBrandName } from "../../constants/brandPriority";
import { EmptyState } from "../../components/ui";
import SEO from "../../components/seo/SEO";
import "./SampleBooks.css";
import { useSamplebookDraft, SamplebookDraftBar } from "../../components/samplebook/SharedSamplebookControls";
import { bookRef } from "../../utils/sharedSamplebook.mjs";

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

/** ✅ 상단 탭: 카테고리 (자재 페이지와 동일하게 구성) */
const CATEGORY_TABS = [
  { id: "all", label: "전체" },
  { id: "데코타일", label: "데코타일" },
  { id: "장판", label: "장판" },
  { id: "마루", label: "마루" },
  { id: "벽지", label: "벽지" },
  { id: "카페트타일", label: "카페트타일" },
];

const PAGE_SIZE = 30;
const firstBrands = ["KCC", "동신", "유성", "LX"];
function brandRank(name) {
  const index = firstBrands.findIndex(b => name?.startsWith(b));
  return index < 0 ? firstBrands.length : index;
}
function categoryRank(category) {
  const index = CATEGORY_TABS.findIndex(tab => tab.id === category);
  return index < 0 ? CATEGORY_TABS.length : index;
}

export default function SampleBooks() {
  const query = useQuery();
  const draft = useSamplebookDraft();

  const [activeTab, setActiveTab] = useState("all");
  const [page, setPage] = useState(1);
  const resultsRef = React.useRef(null);
  const [selectedBrand, setSelectedBrand] = useState("all");
  const [selectedMaterialType, setSelectedMaterialType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBook, setSelectedBook] = useState(null);
  const [dynamicBooks, setDynamicBooks] = useState([]);

  // 자동등록된 Supabase catalog_samplebooks 로드 및 병합
  useEffect(() => {
    let active = true;
    async function loadDynamicSamplebooks() {
      if (!supabase) return;
      try {
        const { data, error } = await supabase
          .from("catalog_samplebooks")
          .select("*")
          .order("created_at", { ascending: false });
        if (!active || error || !Array.isArray(data)) return;
        const mapped = data.map((row) => ({
          id: row.slug || row.id,
          title: row.title,
          brand: row.brand,
          category: row.category || "데코타일",
          cover: row.cover_url || null,
          pdf: row.pdf_url || null,
          catalogUrl: row.pdf_url || null,
          catalogType: row.pdf_url ? "pdf" : "none",
          catalogProvider: row.brand,
          catalogStatus: row.pdf_url ? "verified" : "unverified",
          description: `${row.brand || ""} ${row.series || row.title || ""} 공식 카탈로그`.trim(),
          isRecommended: false,
        }));
        setDynamicBooks(mapped);
      } catch {
        // catalog_samplebooks 미생성 환경에서도 정적 샘플북 정상 유지
      }
    }
    loadDynamicSamplebooks();
    return () => { active = false; };
  }, []);

  const allSampleBooks = useMemo(() => {
    if (!dynamicBooks.length) return sampleBooks;
    const byId = new Map(sampleBooks.map((b) => [b.id, b]));
    for (const dbBook of dynamicBooks) {
      const existing = byId.get(dbBook.id);
      if (!existing || (dbBook.catalogStatus === "verified" && existing.catalogStatus !== "verified")) {
        byId.set(dbBook.id, { ...(existing || {}), ...dbBook });
      }
    }
    return Array.from(byId.values());
  }, [dynamicBooks]);

  useEffect(() => {
    // Check for deep-linked book
    const bookId = query.get("bookId");
    if (bookId) {
      const book = allSampleBooks.find(b => b.id === bookId);
      if (book) setSelectedBook(book);
    }
  }, [query, allSampleBooks]);

  // 카테고리 이동 시 브랜드/재질 필터 초기화
  useEffect(() => {
    setSelectedBrand("all");
    setSelectedMaterialType("all");
  }, [activeTab]);

  // 브랜드 변경 시 재질 필터 초기화
  useEffect(() => {
    setSelectedMaterialType("all");
  }, [selectedBrand]);

  /** ✅ 해당 카테고리에 속한 브랜드 목록 (카테고리별 차등 순서 적용) */
  const brands = useMemo(() => {
    const names = allSampleBooks.filter(b => activeTab === "all" || b.category === activeTab)
      .map(b => b.brand).filter(Boolean);
    const sorted = sortBrandsByPriority([...new Set(names)], activeTab);
    if (activeTab === "all" || activeTab === "데코타일") {
      sorted.sort((a, b) => brandRank(a) - brandRank(b));
    }
    return ["all", ...sorted];
  }, [activeTab, allSampleBooks]);

  /** ✅ 최종 필터링: 카테고리 + 브랜드 + 재질 + 스마트 다중 토큰 검색 */
  const filtered = useMemo(() => {
    const queryTerm = searchQuery.trim().toLowerCase();
    const queryTokens = queryTerm.split(/\s+/).filter(Boolean);

    // 검색어 매칭 함수 (다중 토큰 및 두께/특수문자 유연 매칭)
    const matchesSearch = (sb) => {
      if (queryTokens.length === 0) return true;
      const sbComputedBrand = getComputedBrand(sb);
      const text = [
        sb.title,
        sb.brand,
        sbComputedBrand,
        sb.category,
        sb.materialType,
        sb.description,
        sb.id,
        sb.catalogProvider
      ].filter(Boolean).join(" ").toLowerCase();

      // 특수문자/괄호 제거 정규화 텍스트 (예: (2.0T) -> 2 0t)
      const textClean = text.replace(/[()\-_.,/]/g, " ");

      return queryTokens.every(token => {
        const tokenClean = token.replace(/[()\-_.,/]/g, " ").trim();
        return text.includes(token) || (tokenClean && textClean.includes(tokenClean));
      });
    };

    return allSampleBooks.filter(sb => {
      if (activeTab !== "all" && sb.category !== activeTab) return false;
      if (selectedBrand !== "all" && sb.brand !== selectedBrand) return false;
      if (activeTab === "벽지" && selectedMaterialType !== "all" && sb.materialType !== selectedMaterialType) return false;
      return matchesSearch(sb);
    });
  }, [allSampleBooks, activeTab, selectedBrand, selectedMaterialType, searchQuery]);

  const sortedSampleBooks = useMemo(() => [...filtered].sort((a, b) => {
    const byCategory = categoryRank(a.category) - categoryRank(b.category);
    if (byCategory) return byCategory;
    if (a.category === "데코타일") {
      const byBrand = brandRank(a.brand) - brandRank(b.brand);
      if (byBrand) return byBrand;
    }
    return compareSampleBookPriority(a, b, a.category);
  }), [filtered]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, selectedBrand, selectedMaterialType, searchQuery]);

  const pageCount = Math.ceil(sortedSampleBooks.length / PAGE_SIZE);
  const current = Math.max(1, Math.min(page, pageCount));
  const start = (current - 1) * PAGE_SIZE;
  const visibleBooks = sortedSampleBooks.slice(start, start + PAGE_SIZE);
  function changePage(next) {
    setPage(next);
    resultsRef.current?.scrollIntoView({ block: "start" });
  }

  /** ✅ 샘플북 클릭 시: 페이지 뷰어 내장 제품은 뷰어 오픈, 공식 카탈로그 검증 제품은 직접 새 창 열기, 미확인은 안내 모달 */
  const handleBookClick = (book) => {
    if (book?.pages && Array.isArray(book.pages) && book.pages.length > 0) {
      setSelectedBook(book);
      return;
    }
    const target = getSampleBookTarget(book);
    if (target.isVerified && target.url) {
      openCatalogWindow(target.url);
    } else {
      setSelectedBook(book);
    }
  };

  return (
    <MainLayout className="samplebooks-page" hideFloatingContact>
      <SEO 
        title={SAMPLEBOOK_SEO_TITLE}
        description={SAMPLEBOOK_SEO_DESCRIPTION}
        canonical="https://dkfloor.co.kr/samplebooks"
      />
      <div className="samplebooks-container">
        <main className="sb-content full">
          <SamplebookDraftBar draft={draft} />
          <p style={{ margin: "0 0 10px", fontSize: "14px" }}><Link to="/guide/kcc-flooring-catalogs">KCC 장판·센스타일·센스레이 샘플북 안내</Link> · <Link to="/knowledge/brands/b-356eba741f692920">KDF 유니데코 제품·품번·규격</Link></p>
          <div className="samplebooks-filter-section">
            {/* ✅ 헤더 & 검색창 */}
            <div className="sb-header-search-bar">
              <div className="sb-search-box">
                <span className="sb-search-icon">🔍</span>
                <input
                  type="text"
                  placeholder="샘플북 명칭, 브랜드 (예: 뉴청맥, 보타닉, KCC 센스타일, 신한 벽지) 검색"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="sb-search-input"
                />
                {searchQuery && (
                  <button className="sb-search-clear" onClick={() => setSearchQuery("")} aria-label="검색어 지우기">
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* ✅ 상단 카테고리 탭 */}
            <div className="samplebooks-tabs">
              {CATEGORY_TABS.map((tab) => (
                <button
                  key={tab.id}
                  className={`sb-tab ${activeTab === tab.id ? "active" : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* ✅ 브랜드 필터 (칩 형태) */}
            <div className="brand-filter-row">
              {brands.map((b) => (
                <button
                  key={b}
                  className={`brand-chip ${selectedBrand === b ? "active" : ""}`}
                  onClick={() => setSelectedBrand(b)}
                >
                  {b === "all" ? "전체 브랜드" : getDisplayBrandName(b, activeTab)}
                </button>
              ))}
            </div>

            {/* ✅ 벽지인 경우 재질 필터 추가 */}
            {activeTab === "벽지" && !searchQuery && (
              <div className="brand-filter-row material-type-row">
                {(selectedBrand === "all" ? ["all"] : selectedBrand === "개나리" ? ["all", "프리미엄", "합지(소폭)", "합지(장폭)", "실크", "방염"] : selectedBrand === "LX" ? ["all", "디아망", "합지", "실크", "방염"] : selectedBrand === "서울" ? ["all", "프리미엄", "합지", "실크", "방염"] : ["all", "합지", "실크", "방염"]).map((t) => (
                  <button
                    key={t}
                    className={`brand-chip material-chip ${selectedMaterialType === t ? "active" : ""}`}
                    onClick={() => setSelectedMaterialType(t)}
                  >
                    {t === "all" ? "전체 재질" : t}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div ref={resultsRef} className="results-header samplebooks-count">
            <div className="results-info">
              <span>총 <strong>{sortedSampleBooks.length}</strong>권의 샘플북</span>
              {searchQuery && <span className="sb-search-tag"> 검색어: "{searchQuery}"</span>}
            </div>
          </div>

          {sortedSampleBooks.length > 0 ? (
            <>
            <div className="sb-grid">
              {visibleBooks.map(book => (
                <SampleBookCard
                  key={book.id}
                  book={book}
                  onClick={handleBookClick}
                  shareSelected={draft.refs.includes(bookRef(book))}
                  onShareToggle={bookRef(book) ? () => draft.change(bookRef(book)) : undefined}
                />
              ))}
            </div>
            {pageCount > 1 && (
              <nav className="sb-pagination" aria-label="샘플북 페이지">
                <button disabled={current === 1} onClick={() => changePage(current - 1)}>이전</button>
                {Array.from({ length: pageCount }, (_, i) => (
                  <button key={i} aria-current={current === i + 1 ? "page" : undefined}
                    onClick={() => changePage(i + 1)}>{i + 1}</button>
                ))}
                <button disabled={current === pageCount} onClick={() => changePage(current + 1)}>다음</button>
              </nav>
            )}
            </>
          ) : (
            <EmptyState 
              title={searchQuery ? `'${searchQuery}' 검색 결과가 없습니다` : "샘플북이 준비 중입니다"} 
              description="선택하신 조건에 해당하는 브랜드 샘플북이 아직 준비되지 않았거나 검색어와 일치하는 항목이 없습니다." 
            />
          )}
        </main>
      </div>

      {/* Viewer Modal (미확인 샘플북 안내 또는 딥링크 조회용) */}
      {selectedBook && (
        <SampleBookViewer book={selectedBook} onClose={() => setSelectedBook(null)} />
      )}
    </MainLayout>
  );
}
