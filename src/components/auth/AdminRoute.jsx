import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { InquiryAccessProvider, useInquiryAccess } from '../../contexts/InquiryAccessContext';
import SEO from '../seo/SEO';
import LoadingSpinner from '../ui/LoadingSpinner';

function Pending() {
  return (
    <div style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
      <LoadingSpinner />
      <p style={{ color: '#64748b', fontSize: '14px' }}>관리자 권한을 확인하고 있습니다.</p>
    </div>
  );
}

function VerifiedOperator({ children }) {
  const { client, checking, error, verify } = useInquiryAccess();
  const { logout } = useAuth();
  if (checking) return <Pending />;
  if (!client) {
    // A cached login may still cause /login to redirect here. Let the user clear it explicitly.
    return (
      <main style={{ textAlign: 'center', padding: '64px 16px' }}>
        <p role="alert">{error || '관리자 인증이 필요합니다. 등록한 관리자 이메일로 다시 로그인해 주세요.'}</p>
        <button type="button" onClick={verify}>권한 다시 확인</button>{' '}
        <button type="button" onClick={logout}>로그아웃 후 다시 로그인</button>
      </main>
    );
  }
  return children;
}

export default function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Pending />;
  if (!user?.isLoggedIn) {
    const destination = location.pathname + location.search + location.hash;
    return <Navigate to={`/login?redirect=${encodeURIComponent(destination)}`} replace />;
  }
  if (!user.inquiryOperator || !user.id) return <Navigate to="/" replace />;

  return (
    <>
      <SEO title="관리자 | 동경바닥재" noindex={true} />
      <InquiryAccessProvider key={user.id} operatorId={user.id}>
        <VerifiedOperator>{children}</VerifiedOperator>
      </InquiryAccessProvider>
    </>
  );
}
