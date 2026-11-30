// src/pages/NotFound/NotFound.jsx
import React from 'react';
import { Link } from 'react-router-dom';
import MainLayout from '../../components/layout/MainLayout';
import SEO from '../../components/seo/SEO';

export default function NotFound() {
  return (
    <MainLayout>
      <SEO
        title="페이지를 찾을 수 없습니다 | 동경바닥재"
        description="요청하신 페이지가 존재하지 않거나 이동되었습니다. 동경바닥재 자재찾기에서 원하시는 바닥재를 검색해 보세요."
        noindex={true}
      />
      <div className="container" style={{ padding: '96px 20px', textAlign: 'center', maxWidth: '640px', margin: '0 auto' }}>
        <div style={{ fontSize: '48px', fontWeight: 900, color: '#3a2a1e', marginBottom: '12px' }}>404</div>
        <h1 style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginBottom: '12px' }}>
          요청하신 페이지를 찾을 수 없습니다.
        </h1>
        <p style={{ fontSize: '14.5px', color: '#64748b', lineHeight: 1.65, marginBottom: '28px' }}>
          주소가 잘못 입력되었거나 변경된 페이지입니다. 아래 메뉴에서 원하시는 바닥재·벽지 자재나 가이드를 찾아보세요.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Link to="/" style={{ padding: '10px 20px', borderRadius: '8px', background: '#1e293b', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>
            홈으로 이동
          </Link>
          <Link to="/materials" style={{ padding: '10px 20px', borderRadius: '8px', background: '#8b5e3c', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>
            자재찾기
          </Link>
          <Link to="/decotile" style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid #cbd5e1', color: '#1e293b', fontWeight: 700, textDecoration: 'none' }}>
            데코타일 보기
          </Link>
          <Link to="/vinyl" style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid #cbd5e1', color: '#1e293b', fontWeight: 700, textDecoration: 'none' }}>
            장판 보기
          </Link>
        </div>
      </div>
    </MainLayout>
  );
}
