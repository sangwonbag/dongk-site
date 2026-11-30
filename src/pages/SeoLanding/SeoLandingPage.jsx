// src/pages/SeoLanding/SeoLandingPage.jsx
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import MainLayout from '../../components/layout/MainLayout';
import SEO from '../../components/seo/SEO';
import MaterialCard from '../../components/material/MaterialCard';
import { SEO_LANDING_CONFIGS } from '../../data/seoLandingData';
import { materials as allMaterials } from '../../data/materials.db';
import { GUIDE_ARTICLES } from '../../data/guideData';
import { ArrowRight, CheckCircle2, FileText, Truck, Layers, BookOpen } from 'lucide-react';
import './SeoLandingPage.css';

const BASE_URL = 'https://dkfloor.co.kr';

function matchesFilter(product, filter) {
  if (!product) return false;
  if (product.active === false || product.is_active === false) return false;

  if (filter.category) {
    if (String(product.category || '').trim() !== filter.category) return false;
  }

  if (filter.brand) {
    const b = String(product.brand || '').toLowerCase();
    const target = filter.brand.toLowerCase();
    if (target === 'lx') {
      if (!b.includes('lx') && !b.includes('lg') && !b.includes('하우시스')) return false;
    } else if (!b.includes(target)) {
      return false;
    }
  }

  return true;
}

export default function SeoLandingPage({ routePath }) {
  const config = SEO_LANDING_CONFIGS[routePath] || SEO_LANDING_CONFIGS['/flooring'];

  const matchedProducts = useMemo(() => {
    const list = (allMaterials || []).filter((p) => matchesFilter(p, config.filter || {}));
    return list;
  }, [config]);

  const previewProducts = useMemo(() => matchedProducts.slice(0, 12), [matchedProducts]);

  const linkedGuides = useMemo(() => {
    const slugs = config.relatedGuides || [];
    return slugs.map((slug) => GUIDE_ARTICLES[slug]).filter(Boolean);
  }, [config]);

  const canonicalUrl = `${BASE_URL}${config.path}`;

  const jsonLd = useMemo(() => {
    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '홈', item: `${BASE_URL}/` },
        { '@type': 'ListItem', position: 2, name: config.h1, item: canonicalUrl },
      ],
    };

    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: config.h1,
      description: config.description,
      url: canonicalUrl,
      numberOfItems: previewProducts.length,
      itemListElement: previewProducts.map((p, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${BASE_URL}/materials/${encodeURIComponent(p.id || p.slug || p.code)}`,
        name: `${p.brand || ''} ${p.name || p.code || ''}`.trim(),
      })),
    };

    return [breadcrumb, itemList];
  }, [config, canonicalUrl, previewProducts]);

  return (
    <MainLayout>
      <SEO
        title={config.title}
        description={config.description}
        canonical={canonicalUrl}
        jsonLd={jsonLd}
      />

      <div className="seo-landing-page">
        {/* 상단 브레드크럼 & H1 헤더 */}
        <section className="seo-landing-hero">
          <div className="container">
            <nav className="seo-breadcrumb" aria-label="현재 위치">
              <Link to="/">홈</Link>
              <span>/</span>
              <Link to="/materials">자재찾기</Link>
              <span>/</span>
              <strong>{config.h1}</strong>
            </nav>

            <h1 className="seo-landing-h1">{config.h1}</h1>
            <p className="seo-landing-lead">{config.lead}</p>

            <div className="seo-hero-actions">
              <Link to={config.materialsQuery || '/materials'} className="seo-btn-primary">
                전체 {matchedProducts.length.toLocaleString()}종 자재 검색 <ArrowRight size={16} />
              </Link>
              <Link to="/estimate" className="seo-btn-secondary">
                <FileText size={16} /> 자재 납품·시공 견적문의
              </Link>
              <Link to="/cases" className="seo-btn-outline">
                실제 시공사례 보기
              </Link>
            </div>
          </div>
        </section>

        {/* 실제 판매 상품 그리드 (기존 MaterialCard 그대로 재사용하여 디자인·가격·구매 정책 100% 유지) */}
        <section className="seo-landing-section">
          <div className="container">
            <div className="seo-section-head">
              <div>
                <h2>대표 등록 상품 ({matchedProducts.length.toLocaleString()}종 취급)</h2>
                <p>로그인 시 등록 판매가격 확인 및 장바구니·바로구매가 가능합니다.</p>
              </div>
              <Link to={config.materialsQuery || '/materials'} className="seo-more-link">
                전체 상품 보기 <ArrowRight size={15} />
              </Link>
            </div>

            {previewProducts.length > 0 ? (
              <div className="seo-products-grid">
                {previewProducts.map((product, idx) => (
                  <MaterialCard key={product.id || idx} material={product} priority={idx < 4} />
                ))}
              </div>
            ) : (
              <div className="seo-empty-products">
                <p>등록된 상품을 자재찾기에서 확인해 주세요.</p>
                <Link to="/materials" className="seo-btn-primary">자재찾기 이동</Link>
              </div>
            )}
          </div>
        </section>

        {/* 자재 특징 & 규격 요약 (검색엔진 및 사용자 정보 제공 영역) */}
        <section className="seo-landing-section seo-bg-subtle">
          <div className="container">
            <div className="seo-info-grid">
              <div className="seo-info-card">
                <h3><Layers size={18} /> 주요 특징 및 선택 포인트</h3>
                <ul className="seo-feature-list">
                  {(config.features || []).map((feat, idx) => (
                    <li key={idx}>
                      <CheckCircle2 size={16} className="seo-check-icon" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="seo-info-card">
                <h3><Truck size={18} /> 출고 · 배송 및 시공 연계 안내</h3>
                <ul className="seo-feature-list">
                  <li>
                    <CheckCircle2 size={16} className="seo-check-icon" />
                    <span><strong>직출고 물류:</strong> 경기 하남 물류창고에서 정품 자재를 직접 출고합니다.</span>
                  </li>
                  <li>
                    <CheckCircle2 size={16} className="seo-check-icon" />
                    <span><strong>무료배송 정책:</strong> 데코타일 50평(50박스) 이상 주문 시 무료배송이 적용됩니다.</span>
                  </li>
                  <li>
                    <CheckCircle2 size={16} className="seo-check-icon" />
                    <span><strong>배송 방식:</strong> 대신화물·경동화물 지점 배송, 현장 직송(용달/퀵), 매장 직접 수령 지원.</span>
                  </li>
                  <li>
                    <CheckCircle2 size={16} className="seo-check-icon" />
                    <span><strong>전문 시공 연계:</strong> 수도권 및 주요 지역 전문 시공업체·시공기사 연계 상담 가능 (02-487-9775).</span>
                  </li>
                </ul>
              </div>
            </div>

            {Array.isArray(config.specsTable) && config.specsTable.length > 0 && (
              <div className="seo-spec-table-wrap">
                <h3>공식 규격 및 용도 요약</h3>
                <div className="seo-table-scroll">
                  <table className="seo-spec-table">
                    <thead>
                      <tr>
                        <th>구분 / 라인업</th>
                        <th>두께 · 사양</th>
                        <th>규격 / 구성</th>
                        <th>주요 적용 공간 · 비고</th>
                      </tr>
                    </thead>
                    <tbody>
                      {config.specsTable.map((row, idx) => (
                        <tr key={idx}>
                          <td><strong>{row.label}</strong></td>
                          <td>{row.thickness}</td>
                          <td>{row.size}</td>
                          <td>{row.usage}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 관련 가이드 & 내부 링크 */}
        <section className="seo-landing-section">
          <div className="container">
            {linkedGuides.length > 0 && (
              <div className="seo-guides-block">
                <div className="seo-section-head">
                  <h2><BookOpen size={18} /> 관련 바닥재 가이드</h2>
                  <Link to="/guide" className="seo-more-link">전체 가이드 보기 <ArrowRight size={15} /></Link>
                </div>
                <div className="seo-guides-grid">
                  {linkedGuides.map((g) => (
                    <Link key={g.slug} to={`/guide/${g.slug}`} className="seo-guide-card">
                      <strong>{g.title}</strong>
                      <p>{g.summary || g.subtitle || ''}</p>
                      <span>가이드 읽기 →</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(config.relatedLinks) && config.relatedLinks.length > 0 && (
              <div className="seo-related-links-bar">
                <span className="seo-related-label">관련 페이지 바로가기:</span>
                <div className="seo-related-pills">
                  {config.relatedLinks.map((lnk) => (
                    <Link key={lnk.to} to={lnk.to} className="seo-related-pill">
                      {lnk.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </MainLayout>
  );
}
