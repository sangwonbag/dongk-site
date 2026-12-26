import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { useAuth } from "../../contexts/AuthContext";
import MyQuotes from "./MyQuotes";
import GuestQuoteLink from "./GuestQuoteLink";
import SEO from "../../components/seo/SEO";
import { ChevronRight, RotateCcw } from "lucide-react";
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
