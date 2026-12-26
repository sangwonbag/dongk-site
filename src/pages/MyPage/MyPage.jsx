import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { useAuth } from "../../contexts/AuthContext";
import { getCustomerEstimates } from "../../services/estimateInquiryService";
import CustomerEstimateView from "./CustomerEstimateView";
import MyQuotes from "./MyQuotes";
import GuestQuoteLink from "./GuestQuoteLink";
import SEO from "../../components/seo/SEO";
import { ChevronRight, X, CheckCircle2, RotateCcw } from "lucide-react";
import "./MyPage.css";

export default function MyPage() {
    const { user, loading, openLoginModal, logout } = useAuth();
    const [params] = useSearchParams();
    const inquiryId = params.get("quote") || "";
    const operator = user?.inquiryOperator || user?.role === "admin" || user?.role === "staff";
    const loggedIn = Boolean(user?.id && user?.isLoggedIn);

    return (
        <MainLayout hideFloatingContact>
            <SEO title={inquiryId ? "견적 상세 | 동경바닥재" : "마이페이지 | 동경바닥재"} noindex={true} canonical="https://dkfloor.co.kr/mypage" />
            <div className="mypage-container">
                {loading ? <div className="mypage-loading" role="status">로그인 확인 중…</div>
                    : !loggedIn ? (
                        <div className="mq-message">
                            <h1 className="mypage-title">로그인이 필요해요</h1>
                            <p>문의할 때 사용한 고객 계정으로 로그인해 주세요.</p>
                            <button type="button" className="mq-primary" onClick={openLoginModal}>고객 계정 로그인</button>
                        </div>
                    ) : inquiryId ? (
                        <MyQuotes key={user.id + ":" + inquiryId} user={user} inquiryId={inquiryId} operator={operator} />
                    ) : <Account key={user.id} user={user} operator={operator} logout={logout} />}
            </div>
        </MainLayout>
    );
}

function Account({ user, operator, logout }) {
    const nav = useNavigate();
    return (
        <>
            <div className="mypage-header">
                <h1 className="mypage-title">마이페이지</h1>
                <button type="button" className="btn-mypage-logout" onClick={() => { logout(); nav("/login"); }}>로그아웃</button>
            </div>
            <button type="button" className="mypage-reorder-link" onClick={() => nav("/orders")}>
                <RotateCcw size={21} aria-hidden="true" />
                <span><strong>주문내역 · 다시 주문</strong><small>지난 주문에서 자재와 수량을 바로 선택</small></span>
                <ChevronRight size={20} aria-hidden="true" />
            </button>
            <div className="mypage-content">
                {!operator && <GuestQuoteLink />}
                <MyQuotes user={user} operator={operator} />
                <LegacyEstimates user={user} />
                {/* User Info Section */}
                <section className="mypage-section">
                    <h2 className="section-title">내 정보</h2>
                    <div className="info-card">
                        <div className="info-row">
                            <span className="info-label">이름</span>
                            <span className="info-value">{user.name}</span>
                        </div>
                        <div className="info-row">
                            <span className="info-label">아이디</span>
                            <span className="info-value">{user.username}</span>
                        </div>
                        <div className="info-row">
                            <span className="info-label">전화번호</span>
                            <span className="info-value">{user.phone}</span>
                        </div>
                        <div className="info-row">
                            <span className="info-label">회원 구분</span>
                            <span className="info-value">{user.user_type}</span>
                        </div>
                        {user.company_name && (
                            <div className="info-row">
                                <span className="info-label">업체명</span>
                                <span className="info-value">{user.company_name}</span>
                            </div>
                        )}
                        {user.address && (
                            <div className="info-row">
                                <span className="info-label">주소</span>
                                <span className="info-value">{user.address}</span>
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </>
    );
}

// Older estimates use a separate store. Their availability must never block the inquiry inbox.
function LegacyEstimates({ user }) {
    const [estimates, setEstimates] = useState([]);
    const [selectedEstimate, setSelectedEstimate] = useState(null);
    useEffect(() => {
        let active = true;
        getCustomerEstimates({ id: user.id }).then(rows => {
            if (active && Array.isArray(rows)) setEstimates(rows);
        }).catch(() => { /* Some installations have no legacy estimate table. */ });
        return () => { active = false; };
    }, [user.id]);

    if (!estimates.length) return null;
    return (
        <>
            <section className="mypage-section mq-legacy">
                <div className="section-title-row">
                    <h2 className="section-title">이전 상담 및 견적</h2>
                    <span className="count-badge">{estimates.length}건</span>
                </div>
                <div className="mypage-estimate-list">
                    {estimates.map(item => {
                        const firstItem = item.selected_items && item.selected_items.length > 0 ? item.selected_items[0] : null;
                        const matName = firstItem ? (firstItem.product_name || firstItem.name) : '선택 자재';
                        const isConfirmed = Boolean(item.quote_confirmed || item.quote_confirmed_at || (item.status === '견적 안내' && Number(item.final_amount) > 0));
                        const displayTotal = isConfirmed && item.final_amount && Number(item.final_amount) > 0 
                          ? Number(item.final_amount) 
                          : (isConfirmed && item.total && Number(item.total) > 0 ? Number(item.total) : 0);

                        return (
                            <button type="button" key={item.id} className="mypage-estimate-card" onClick={() => setSelectedEstimate(item)}>
                                <span className="card-top font-mono">
                                    <span>접수일: {new Date(item.created_at).toLocaleDateString('ko-KR')}</span>
                                    <span className="est-no">[{item.estimate_no || item.id.substring(0, 8)}]</span>
                                </span>
                                <span className="card-mid">
                                    <strong className="mat-title">{matName} {item.selected_items?.length > 1 ? `외 ${item.selected_items.length - 1}건` : ''}</strong>
                                    <span className="badge-wrap">
                                        {item.customer_response === 'approved' ? (
                                            <span className="badge-status badge-approved"><CheckCircle2 size={12} /> 진행 요청 완료</span>
                                        ) : item.customer_response === 'on_hold' ? (
                                            <span className="badge-status badge-hold">고객 보류</span>
                                        ) : (
                                            <span className="badge-status badge-ready">{item.status || '상담 진행 중'}</span>
                                        )}
                                    </span>
                                </span>
                                <span className="card-bot">
                                    <span className="location-text">현장: {item.site_address || '주소 미입력'} ({item.area_pyeong ? `${item.area_pyeong}평` : '-'})</span>
                                    <span className="amount-text font-mono">
                                        {isConfirmed && displayTotal > 0 ? `${displayTotal.toLocaleString()}원` : '견적 산정 중'}
                                        <ChevronRight size={16} />
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>
            {/* Customer Quote Detail Modal */}
            {selectedEstimate && (
                <div className="customer-modal-overlay" onClick={() => setSelectedEstimate(null)}>
                    <div role="dialog" aria-modal="true" aria-label="이전 시공 견적 상세서" className="customer-modal-content" onClick={e => e.stopPropagation()}>
                        <div className="customer-modal-header">
                            <h2>시공 견적 상세서</h2>
                            <button type="button" aria-label="견적 닫기" className="btn-modal-close" onClick={() => setSelectedEstimate(null)}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="customer-modal-body">
                            <CustomerEstimateView
                                estimateData={selectedEstimate}
                                isModal={true}
                                onClose={() => setSelectedEstimate(null)}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
