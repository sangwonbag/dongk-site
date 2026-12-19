import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import MainLayout from '../../../components/layout/MainLayout';
import { supabase } from '../../../lib/supabaseClient';
import { requireVerifiedOrderAdmin } from '../../../services/orderAccess';
import { parseAdminMemoTags } from '../../../services/orderService';
import { useAuth } from '../../../contexts/AuthContext';
import { useInquiryAccess } from '../../../contexts/InquiryAccessContext';
import { 
  FileText, 
  Layers, 
  MessageSquare, 
  LogOut, 
  Clipboard, 
  Wand2, 
  Users, 
  TrendingUp, 
  Activity, 
  AlertCircle,
  RefreshCw,
  LayoutGrid
} from 'lucide-react';
import './AdminDashboard.css';

async function getInquiryStats(client, signal) {
  const totals = { new: 0, checking: 0, quoted: 0, done: 0, cancelled: 0, failed: 0, unread: 0 };
  // Supabase limits response size. Count each status across all pages without fetching customer details.
  let offset = 0;
  while (!signal.aborted) {
    const { data, count, error } = await client.from('inquiries')
      .select('status, is_read', { count: 'exact' })
      .order('id').range(offset, offset + 999).abortSignal(signal);
    if (error) throw error;
    for (const row of data) {
      const status = row.status || 'new';
      if (Object.hasOwn(totals, status) && status !== 'unread') totals[status]++;
      if (row.is_read !== true) totals.unread++;
    }
    offset += data.length;
    if (!data.length || (count == null ? data.length < 1000 : offset >= count)) return totals;
  }
}

export default function AdminDashboard() {
  const { logout } = useAuth();
  const { client, checking } = useInquiryAccess();
  const inquiryClient = checking ? null : client;
  const navigate = useNavigate();

  // Statistics states
  const [stats, setStats] = useState({
    todayVisitors: 0,
    weekVisitors: 0,
    todayNewOrders: 0,
    pendingOrders: 0,
    totalProducts: 0,
    activeProducts: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Keep inquiry counts scoped to the verified operator, independent of other cards.
  const [snapshot, setSnapshot] = useState(null);
  const inquiries = inquiryClient && snapshot?.owner === inquiryClient ? snapshot.totals : null;
  useEffect(() => {
    if (!inquiryClient || loading) return;
    let request;
    function refresh() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      getInquiryStats(inquiryClient, signal).then(totals => {
        if (!signal.aborted) setSnapshot({ owner: inquiryClient, totals });
      }).catch(() => {
        if (!signal.aborted) setSnapshot({ owner: inquiryClient, totals: null });
      });
    }
    refresh();
    window.addEventListener('dk-inquiry-arrived', refresh);
    return () => {
      request.abort();
      window.removeEventListener('dk-inquiry-arrived', refresh);
      setSnapshot(null);
    };
  }, [inquiryClient, loading]);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    
    let visitorLogs = [];
    let productRows = [];
    let orderRows = [];

    try {
      if (!supabase) {
        throw new Error('SUPABASE_NOT_INITIALIZED');
      }

      // Fetch Visitor Logs safely
      try {
        const { data } = await supabase.from('visitor_logs').select('session_id, created_at, is_admin');
        visitorLogs = data || [];
      } catch (err) {
        console.warn('visitor_logs table load fallback:', err);
      }

      // Fetch Products safely
      try {
        const { data } = await supabase.from('products').select('is_active');
        productRows = data || [];
      } catch (err) {
        console.warn('products table load fallback:', err);
      }

      // Fetch Orders safely (using only existing columns and parsing admin_memo tags)
      try {
        const orderClient = await requireVerifiedOrderAdmin();
        const { data,error:orderError } = await orderClient.from('orders').select('status, created_at, payment_status, total_amount, admin_memo');
        if (orderError) throw orderError;
        orderRows = (data || []).map(row => {
          const { tags } = parseAdminMemoTags(row.admin_memo || '');
          const finalBilling = Math.max(0, (Number(row.total_amount) || 0) + (tags.extra_charge_amount || 0) - (tags.extra_discount_amount || 0));
          const isPaid = row.payment_status === 'paid' || row.payment_status === '입금완료';
          const totalPaid = isPaid ? finalBilling : (tags.payment_logs || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
          const outstanding = isPaid ? 0 : Math.max(0, finalBilling - totalPaid);

          return {
            ...row,
            construction_status: tags.construction_status || '일정 미정',
            construction_date: tags.construction_date || null,
            shipment_status: tags.shipment_status || '대기',
            final_billing_amount: finalBilling,
            total_paid_amount: totalPaid,
            outstanding_balance: outstanding
          };
        });
      } catch (err) {
        throw err;
      }

      // Calculate statistics
      const now = new Date();
      const todayIso = now.toISOString().split('T')[0];
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOf7DaysAgo = new Date(startOfToday.getTime() - 7 * 24 * 60 * 60 * 1000);

      const nonAdminLogs = visitorLogs.filter(l => !l.is_admin);
      
      const getUniqueSessions = (startDate) => {
        const filtered = nonAdminLogs.filter(log => new Date(log.created_at) >= startDate);
        return new Set(filtered.map(log => log.session_id)).size;
      };

      const todayVisitors = getUniqueSessions(startOfToday);
      const weekVisitors = getUniqueSessions(startOf7DaysAgo);

      const todayNewOrders = orderRows.filter(o => {
        if (!o.created_at) return false;
        return new Date(o.created_at) >= startOfToday;
      }).length;

      const pendingOrders = orderRows.filter(
        o => o.status !== '완료' && o.status !== '취소'
      ).length;

      // Operational Metrics
      const todayConstructionCount = orderRows.filter(o => o.construction_date === todayIso).length;
      const shipmentPendingCount = orderRows.filter(o => o.shipment_status === '대기' || o.shipment_status === '준비중').length;
      const unpaidOrdersCount = orderRows.filter(o => (o.outstanding_balance ?? Math.max(0, (o.final_billing_amount || o.total_amount || 0) - (o.total_paid_amount || 0))) > 0).length;
      const totalOutstandingBalance = orderRows.reduce((sum, o) => {
        const bal = o.outstanding_balance ?? Math.max(0, (o.final_billing_amount || o.total_amount || 0) - (o.total_paid_amount || 0));
        return sum + bal;
      }, 0);

      const totalProducts = productRows.length;
      const activeProducts = productRows.filter(p => p.is_active).length;

      setStats({
        todayVisitors,
        weekVisitors,
        todayNewOrders,
        pendingOrders,
        todayConstructionCount,
        shipmentPendingCount,
        unpaidOrdersCount,
        totalOutstandingBalance,
        totalProducts,
        activeProducts
      });
    } catch (err) {
      console.error('[Dashboard Fetch Stats Error]', err);
      setError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <MainLayout>
      <div className="admin-dashboard-container">
        {/* Header */}
        <div className="dashboard-header-row">
          <div className="dashboard-header">
            <h1>관리자 대시보드</h1>
            <p>동경바닥재 사이트 현황을 실시간으로 관리하고 처리 내역을 조회합니다.</p>
          </div>
          <button className="btn-dashboard-refresh" onClick={fetchStats} disabled={loading}>
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            새로고침
          </button>
        </div>

        {/* 1. Supabase Environment Warning or Error */}
        {error && (
          <div className="dashboard-error-banner">
            <AlertCircle size={20} className="icon-error" />
            <div className="error-text">
              {error === 'SUPABASE_NOT_INITIALIZED' ? (
                <>
                  <strong>Supabase 연결 실패:</strong> 환경변수(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) 확인이 필요합니다.
                </>
              ) : (
                <>
                  <strong>데이터를 로드하는 도중 오류가 발생했습니다:</strong> {error}
                </>
              )}
            </div>
            {error !== 'SUPABASE_NOT_INITIALIZED' && (
              <button className="btn-retry" onClick={fetchStats}>재시도</button>
            )}
          </div>
        )}

        {/* 2. Summary stats cards */}
        <div className="dashboard-stats-grid">
          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-lbl">오늘 유입 트래픽</span>
              <Users size={16} className="stat-icon text-blue" />
            </div>
            <strong className="stat-val">{loading ? '-' : `${stats.todayVisitors}명`}</strong>
            <span className="stat-desc">최근 7일: {loading ? '-' : `${stats.weekVisitors}명`}</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-lbl">자재주문 현황</span>
              <Clipboard size={16} className="stat-icon text-indigo" />
            </div>
            <strong className="stat-val highlighted">{loading || error ? '-' : `${stats.pendingOrders}건`}</strong>
            <span className="stat-desc">오늘 신규 주문: {loading || error ? '-' : `${stats.todayNewOrders}건`}</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-lbl">견적문의 현황</span>
              <FileText size={16} className="stat-icon text-emerald" />
            </div>
            {checking ? <span className="stat-desc">로그인 확인 중</span> : !inquiryClient ? (
              <Link to="/admin/inquiries" className="stat-lbl text-emerald">견적문의 열기</Link>
            ) : inquiries ? (
              <>
                <strong className="stat-val highlighted-green">신규 {inquiries.new}건</strong>
                <span className="stat-desc">상담 중 {inquiries.checking} · 견적 안내 {inquiries.quoted} · 처리완료 {inquiries.done}</span>
                <span className="stat-desc">처리 보류 {inquiries.failed} · 취소 {inquiries.cancelled}</span>
              </>
            ) : (
              <span className="stat-desc">{snapshot?.owner === inquiryClient ? '견적문의 현황을 불러오지 못했습니다.' : '불러오는 중'}</span>
            )}
          </div>

          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-lbl">현장 수금 & 미수금</span>
              <Activity size={16} className="stat-icon text-rose" />
            </div>
            <strong className="stat-val text-red">{loading ? '-' : `${(stats.totalOutstandingBalance || 0).toLocaleString()}원`}</strong>
            <span className="stat-desc">미수 주문: {stats.unpaidOrdersCount || 0}건 / 전체 총액</span>
          </div>
        </div>

        {/* 2.5 Today's Operations & Tasks */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '20px 24px', marginBottom: '28px', boxShadow: 'var(--shadow-sm)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '800', color: 'var(--primary)', margin: '0 0 14px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>⚡ 오늘 업무 & 현장 운영 할 일</span>
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <div onClick={() => navigate('/admin-orders?filter=오늘시공')} style={{ backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '14px', borderRadius: '8px', cursor: 'pointer' }}>
              <div style={{ fontSize: '12px', color: '#0369a1', fontWeight: '700' }}>오늘 시공 예정</div>
              <div style={{ fontSize: '20px', fontWeight: '900', color: '#0284c7', marginTop: '4px' }}>{stats.todayConstructionCount || 0}건</div>
            </div>
            <div onClick={() => navigate('/admin-orders?filter=출고대기')} style={{ backgroundColor: '#fff7ed', border: '1px solid #fed7aa', padding: '14px', borderRadius: '8px', cursor: 'pointer' }}>
              <div style={{ fontSize: '12px', color: '#c2410c', fontWeight: '700' }}>자재 출고 대기</div>
              <div style={{ fontSize: '20px', fontWeight: '900', color: '#ea580c', marginTop: '4px' }}>{stats.shipmentPendingCount || 0}건</div>
            </div>
            <button type="button" onClick={() => navigate('/admin/inquiries?unread=1')} style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '14px', borderRadius: '8px', cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ fontSize: '12px', color: '#15803d', fontWeight: '700' }}>읽지 않은 견적문의</span>
              <span style={{ display: 'block', fontSize: inquiries ? '20px' : '14px', fontWeight: '700', color: '#15803d', marginTop: '4px' }}>
                {inquiries ? `${inquiries.unread}건` : !checking && !inquiryClient ? '목록 보기' : '–'}
              </span>
            </button>
            <div onClick={() => navigate('/admin-orders?filter=미수주문')} style={{ backgroundColor: '#fff1f2', border: '1px solid #fecdd3', padding: '14px', borderRadius: '8px', cursor: 'pointer' }}>
              <div style={{ fontSize: '12px', color: '#be123c', fontWeight: '700' }}>미수금 확인 대상</div>
              <div style={{ fontSize: '20px', fontWeight: '900', color: '#e11d48', marginTop: '4px' }}>{stats.unpaidOrdersCount || 0}건</div>
            </div>
          </div>
        </div>

        {/* 3. Reorganized menu buttons grid */}
        <div className="dashboard-menu-grid">
          <button className="dashboard-card" onClick={() => navigate('/admin-orders')}>
            <Clipboard size={32} className="card-icon text-indigo" />
            <div className="card-title">자재주문 관리</div>
            <div className="card-desc">고객이 접수한 주문 목록 조회 및 상태 변경</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/inquiries')}>
            <MessageSquare size={32} className="card-icon text-emerald" />
            <div className="card-title">견적문의 관리</div>
            <div className="card-desc">견적신청과 상담문의를 한곳에서 확인하고 처리 상태와 메모를 관리합니다.</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/products')}>
            <LayoutGrid size={32} className="card-icon text-rose" />
            <div className="card-title">상품 관리</div>
            <div className="card-desc">사이트에 노출되는 판매 상품 목록과 진열 여부 설정</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/materials')}>
            <Layers size={32} className="card-icon text-purple" />
            <div className="card-title">자재 관리</div>
            <div className="card-desc">전체 자재 DB 규격, 단가, 브랜드, 카테고리 관리</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/catalog-ingest')}>
            <FileText size={32} className="card-icon text-emerald" />
            <div className="card-title">카탈로그 자동등록</div>
            <div className="card-desc">PDF·ZIP 직접 업로드(TUS), 자동 분석·미리보기·승인 및 샘플북 등록</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/prompt-assistant')}>
            <Wand2 size={32} className="card-icon text-violet" />
            <div className="card-title">작업 프롬프트 비서</div>
            <div className="card-desc">디자인 및 코드 변경 요청을 위한 지시서 프롬프트 작성</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/construction-cases')}>
            <Activity size={32} className="card-icon text-teal" />
            <div className="card-title">시공사례 관리</div>
            <div className="card-desc">시공 포트폴리오 사례 등록 및 대표 이미지 관리</div>
          </button>

          <button className="dashboard-card" onClick={() => navigate('/admin/analytics')}>
            <TrendingUp size={32} className="card-icon text-blue" />
            <div className="card-title">방문자 통계</div>
            <div className="card-desc">접속 트래픽 집계 및 인기 페이지 실시간 분석</div>
          </button>
        </div>

        {/* Action button */}
        <div className="dashboard-actions">
          <button className="btn-logout" onClick={handleLogout}>
            <LogOut size={18} />
            로그아웃
          </button>
        </div>
      </div>
    </MainLayout>
  );
}
