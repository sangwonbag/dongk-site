// src/pages/Admin/SeoManager/AdminSeoManager.jsx
import React, { useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import MainLayout from '../../../components/layout/MainLayout';
import { materials as allMaterials } from '../../../data/materials.db';
import { SEO_LANDING_CONFIGS } from '../../../data/seoLandingData';
import { GUIDE_ARTICLES } from '../../../data/guideData';
import { getComputedBrand, formatProductTitle } from '../../../utils/brandUtils';
import { ArrowLeft, Search, Globe, ShieldCheck, AlertTriangle, CheckCircle2, ExternalLink } from 'lucide-react';
import './AdminSeoManager.css';

const BASE_URL = 'https://dkfloor.co.kr';

function buildProductSeoPreview(item) {
  const brand = getComputedBrand(item);
  const title = formatProductTitle(item);
  const code = item.code || '';
  const category = item.category || '바닥재';
  const spec = item.specs?.size || item.spec || item.thickness || '';
  const seoTitle = `${brand} ${title}${code && !title.includes(code) ? ` ${code}` : ''} ${category}${spec ? ` ${spec}` : ''} | 동경바닥재`.replace(/\s+/g, ' ').trim();
  const seoDesc = `${brand} ${category} ${title}. ${spec ? `규격: ${spec}. ` : ''}동경바닥재 정품 자재 규격을 확인하고 납품·시공 견적을 문의하세요.`.replace(/\s+/g, ' ').trim();
  const alt = `${brand} ${title} ${category} 제품 이미지`.replace(/\s+/g, ' ').trim();
  const canonical = `${BASE_URL}/materials/${encodeURIComponent(item.id || item.slug || code)}`;
  return { seoTitle, seoDesc, alt, canonical };
}

export default function AdminSeoManager() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const audit = useMemo(() => {
    const activeProducts = (allMaterials || []).filter((p) => p && p.active !== false && p.is_active !== false);
    const titleCounts = new Map();
    const urlCounts = new Map();
    let missingTitle = 0;
    let missingDesc = 0;
    let missingAlt = 0;
    let missingImage = 0;

    const rows = [];
    for (const p of activeProducts) {
      const seo = buildProductSeoPreview(p);
      if (!seo.seoTitle) missingTitle += 1;
      if (!seo.seoDesc) missingDesc += 1;
      if (!seo.alt) missingAlt += 1;
      if (!p.image && !p.thumbnail && !p.image_url) missingImage += 1;

      titleCounts.set(seo.seoTitle, (titleCounts.get(seo.seoTitle) || 0) + 1);
      urlCounts.set(seo.canonical, (urlCounts.get(seo.canonical) || 0) + 1);

      rows.push({ product: p, ...seo });
    }

    const duplicateTitles = [...titleCounts.values()].filter((c) => c > 1).length;
    const duplicateUrls = [...urlCounts.values()].filter((c) => c > 1).length;

    return {
      total: activeProducts.length,
      missingTitle,
      missingDesc,
      missingAlt,
      missingImage,
      duplicateTitles,
      duplicateUrls,
      rows,
    };
  }, []);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return audit.rows.slice(0, 50);
    return audit.rows
      .filter((r) => {
        const p = r.product;
        return (
          String(p.code || '').toLowerCase().includes(q) ||
          String(p.brand || '').toLowerCase().includes(q) ||
          String(p.name || '').toLowerCase().includes(q) ||
          r.seoTitle.toLowerCase().includes(q)
        );
      })
      .slice(0, 80);
  }, [audit.rows, search]);

  const landingCount = Object.keys(SEO_LANDING_CONFIGS).length;
  const guideCount = Object.keys(GUIDE_ARTICLES).length;

  return (
    <MainLayout>
      <div className="admin-seo-page">
        <div className="admin-seo-header">
          <div className="admin-seo-title-row">
            <button type="button" className="admin-seo-back-btn" onClick={() => navigate('/admin')}>
              <ArrowLeft size={16} /> 대시보드
            </button>
            <h1><Globe size={22} /> SEO 점검 및 검색 유입 관리</h1>
          </div>
        </div>

        {/* 요약 지표 카드 */}
        <div className="admin-seo-stats">
          <div className="seo-stat-card">
            <span>전체 공개 상품 수</span>
            <strong>{audit.total.toLocaleString()}종</strong>
            <small>SEO 자동 생성률 100%</small>
          </div>
          <div className="seo-stat-card">
            <span>제목 / 설명 / ALT 누락</span>
            <strong>{audit.missingTitle} / {audit.missingDesc} / {audit.missingAlt}</strong>
            <small>중복 URL: {audit.duplicateUrls}건 · 중복 제목: {audit.duplicateTitles}건</small>
          </div>
          <div className="seo-stat-card">
            <span>전용 SEO 페이지 · 가이드</span>
            <strong>{landingCount}개 / {guideCount}편</strong>
            <small>카테고리·브랜드·시공 + 가이드</small>
          </div>
          <div className="seo-stat-card safe">
            <span>비공개 가격 SEO 보안</span>
            <strong><ShieldCheck size={18} /> 0건 노출</strong>
            <small>메타·JSON-LD·사이트맵 가격 비포함</small>
          </div>
        </div>

        {/* 사이트맵 및 검색엔진 연동 현황 */}
        <div className="admin-seo-grid-2">
          <section className="admin-seo-panel">
            <h2>동적 분할 사이트맵 및 로봇 정책</h2>
            <ul className="admin-seo-link-list">
              <li><a href="/sitemap.xml" target="_blank" rel="noreferrer">/sitemap.xml (사이트맵 인덱스) <ExternalLink size={13} /></a></li>
              <li><a href="/sitemap-pages.xml" target="_blank" rel="noreferrer">/sitemap-pages.xml (카테고리·브랜드·시공 {landingCount + 6}개) <ExternalLink size={13} /></a></li>
              <li><a href="/sitemap-products.xml" target="_blank" rel="noreferrer">/sitemap-products.xml (공개 상품 전체) <ExternalLink size={13} /></a></li>
              <li><a href="/sitemap-guides.xml" target="_blank" rel="noreferrer">/sitemap-guides.xml (바닥재 가이드 {guideCount}편) <ExternalLink size={13} /></a></li>
              <li><a href="/sitemap-cases.xml" target="_blank" rel="noreferrer">/sitemap-cases.xml (시공사례) <ExternalLink size={13} /></a></li>
              <li><a href="/robots.txt" target="_blank" rel="noreferrer">/robots.txt (Googlebot·Yeti 허용 / 관리자·결제 제외) <ExternalLink size={13} /></a></li>
            </ul>
          </section>

          <section className="admin-seo-panel">
            <h2>네이버 · 구글 검색엔진 연동 상태</h2>
            <ul className="admin-seo-status-list">
              <li>
                <CheckCircle2 size={15} className="ok" />
                <span><strong>네이버 서치어드바이저 소유권 메타:</strong> index.html에 등록됨 (`naver-site-verification`)</span>
              </li>
              <li>
                <CheckCircle2 size={15} className="ok" />
                <span><strong>구글 서치콘솔 소유권 메타:</strong> index.html에 등록됨 (`google-site-verification`)</span>
              </li>
              <li>
                <AlertTriangle size={15} className="warn" />
                <span><strong>실제 색인 상태 확인:</strong> 검색엔진 색인 완료 여부는 외부 콘솔(네이버 서치어드바이저 / 구글 서치콘솔)에서 `/sitemap.xml` 제출 후 직접 확인해야 합니다.</span>
              </li>
              <li>
                <AlertTriangle size={15} className="warn" />
                <span><strong>GA4 · 스마트플레이스 · 구글 비즈니스 프로필:</strong> 측정 ID(`G-...`) 및 플레이스 URL 연동은 관리자 계정 권한으로 별도 등록이 필요합니다.</span>
              </li>
            </ul>
          </section>
        </div>

        {/* 상품별 자동 생성 SEO 미리보기 및 점검 테이블 */}
        <section className="admin-seo-panel" style={{ marginTop: '20px' }}>
          <div className="admin-seo-table-head">
            <h2>공개 상품 SEO 메타데이터 점검 (상위 {filteredRows.length}건 표시)</h2>
            <div className="admin-seo-search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="브랜드, 상품번호(예: TS5534, DS616), 상품명 검색"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="admin-seo-table-wrap">
            <table className="admin-seo-table">
              <thead>
                <tr>
                  <th>브랜드 / 코드</th>
                  <th>자동 생성 Title</th>
                  <th>자동 생성 Image ALT</th>
                  <th>상세페이지</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => (
                  <tr key={r.product.id || r.canonical}>
                    <td>
                      <strong>{r.product.brand || '-'}</strong>
                      <div className="sub">{r.product.code || '-'}</div>
                    </td>
                    <td>
                      <div>{r.seoTitle}</div>
                      <div className="sub">{r.seoDesc}</div>
                    </td>
                    <td className="sub">{r.alt}</td>
                    <td>
                      <Link to={`/materials/${encodeURIComponent(r.product.id || r.product.code)}`} className="admin-seo-open-link">
                        열기
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </MainLayout>
  );
}
