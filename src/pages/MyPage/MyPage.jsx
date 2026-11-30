// src/pages/MyPage/MyPage.jsx
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import MainLayout from "../../components/layout/MainLayout";
import { getCurrentUser, logout } from "../../lib/auth";
import { useAuth } from "../../contexts/AuthContext";
import { getCustomerEstimates } from "../../services/estimateInquiryService";
import { fetchMyBusinessProfile, getBusinessLicenseSignedUrl } from "../../services/businessVerificationService";
import { getBusinessStatusMeta } from "../../utils/businessVerificationUtils";
import BusinessVerificationForm from "../../components/business/BusinessVerificationForm";
import CustomerEstimateView from "./CustomerEstimateView";
import SEO from "../../components/seo/SEO";
import { FileText, ChevronRight, X, CheckCircle2, Building2, ShoppingBag, ShieldCheck, AlertTriangle, Edit3 } from "lucide-react";
import "./MyPage.css";

export default function MyPage() {
    const nav = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user: authUser, updateUserBusinessProfile } = useAuth();
    const [user, setUser] = useState(null);
    const [businessProfile, setBusinessProfile] = useState(null);
    const [loadingBiz, setLoadingBiz] = useState(false);
    const [isEditingBiz, setIsEditingBiz] = useState(false);
    const [estimates, setEstimates] = useState([]);
    const [loadingEst, setLoadingEst] = useState(true);
    const [selectedEstimate, setSelectedEstimate] = useState(null);

    const activeTab = searchParams.get("tab") || "overview";

    useEffect(() => {
        const currentUser = authUser || getCurrentUser();
        if (!currentUser) {
            alert("로그인이 필요합니다.");
            nav("/login");
            return;
        }
        setUser(currentUser);
        fetchUserEstimates(currentUser);
        loadBusinessProfile(currentUser);
    }, [nav, authUser?.id]);

    const loadBusinessProfile = async (currentUser) => {
        setLoadingBiz(true);
        try {
            const prof = await fetchMyBusinessProfile();
            if (prof) {
                setBusinessProfile(prof);
                updateUserBusinessProfile(prof);
            } else {
                setBusinessProfile(currentUser);
            }
        } catch {
            setBusinessProfile(currentUser);
        } finally {
            setLoadingBiz(false);
        }
    };

    const fetchUserEstimates = async (currentUser) => {
        setLoadingEst(true);
        try {
            const data = await getCustomerEstimates(currentUser);
            setEstimates(data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoadingEst(false);
        }
    };

    const handleLogout = () => {
        logout();
        nav("/login");
    };

    const handleOpenLicense = async () => {
        try {
            const data = await getBusinessLicenseSignedUrl(activeBiz?.id);
            window.open(data.signedUrl, "_blank", "noopener,noreferrer");
        } catch (err) {
            alert(err.message || "사업자등록증 파일을 열 수 없습니다.");
        }
    };

    const handleBizSaved = (result) => {
        if (result?.profile) {
            setBusinessProfile(result.profile);
            updateUserBusinessProfile(result.profile);
        }
        setIsEditingBiz(false);
    };

    if (!user) return <MainLayout><SEO title="마이페이지 | 동경바닥재" noindex={true} /><div className="mypage-loading">로딩 중...</div></MainLayout>;

    const activeBiz = businessProfile || user;
    const bizStatus = activeBiz?.business_verification_status || "unregistered";
    const statusMeta = getBusinessStatusMeta(bizStatus);

    return (
        <MainLayout>
            <SEO title="마이페이지 | 동경바닥재" noindex={true} canonical="https://dkfloor.co.kr/mypage" />
            <div className="mypage-container">
                <div className="mypage-header">
                    <h1 className="mypage-title">마이페이지</h1>
                    <button className="btn-mypage-logout" onClick={handleLogout}>로그아웃</button>
                </div>

                {/* 마이페이지 상단 탭 네비게이션 */}
                <div className="mypage-tabs">
                    <button
                        type="button"
                        className={`mypage-tab-btn ${activeTab === "overview" ? "active" : ""}`}
                        onClick={() => setSearchParams({ tab: "overview" })}
                    >
                        내 정보 · 견적
                    </button>
                    <button
                        type="button"
                        className={`mypage-tab-btn ${activeTab === "business" ? "active" : ""}`}
                        onClick={() => setSearchParams({ tab: "business" })}
                    >
                        <Building2 size={15} /> 사업자 정보 관리
                        <span className={`mypage-biz-dot tone-${statusMeta.tone}`}>{statusMeta.label}</span>
                    </button>
                    <button
                        type="button"
                        className="mypage-tab-btn"
                        onClick={() => nav("/orders")}
                    >
                        <ShoppingBag size={15} /> 주문내역 조회
                    </button>
                </div>

                {activeTab === "business" ? (
                    <div className="mypage-content">
                        <section className="mypage-section">
                            <div className="section-title-row">
                                <h2 className="section-title">사업자 정보 및 인증 상태</h2>
                                <span className={`mypage-status-badge tone-${statusMeta.tone}`}>
                                    {statusMeta.label}
                                </span>
                            </div>

                            {loadingBiz ? (
                                <div className="mypage-loading-sm">사업자 정보를 불러오는 중...</div>
                            ) : (
                                <>
                                    <div className={`mypage-biz-summary-banner tone-${statusMeta.tone}`}>
                                        {bizStatus === "verified" ? <ShieldCheck size={18} /> : <AlertTriangle size={18} />}
                                        <div>
                                            <strong>{statusMeta.label}</strong>
                                            <p>{statusMeta.description}</p>
                                            {bizStatus === "rejected" && activeBiz?.business_rejection_reason && (
                                                <p className="mypage-rejection-text">
                                                    반려/실패 사유: {activeBiz.business_rejection_reason}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {activeBiz?.business_number && !isEditingBiz ? (
                                        <div className="info-card mypage-biz-info-card">
                                            <div className="info-row">
                                                <span className="info-label">사업자 구분</span>
                                                <span className="info-value">
                                                    {activeBiz.business_type === "corporate" ? "법인사업자" : "개인사업자"}
                                                </span>
                                            </div>
                                            <div className="info-row">
                                                <span className="info-label">사업자등록번호</span>
                                                <span className="info-value">{activeBiz.business_number}</span>
                                            </div>
                                            <div className="info-row">
                                                <span className="info-label">상호 / 법인명</span>
                                                <span className="info-value">{activeBiz.business_name || activeBiz.company_name || "-"}</span>
                                            </div>
                                            <div className="info-row">
                                                <span className="info-label">대표자 성명</span>
                                                <span className="info-value">{activeBiz.representative_name || "-"}</span>
                                            </div>
                                            <div className="info-row">
                                                <span className="info-label">개업연월일</span>
                                                <span className="info-value">{activeBiz.opening_date || "-"}</span>
                                            </div>
                                            {activeBiz.business_type === "corporate" && (
                                                <div className="info-row">
                                                    <span className="info-label">법인등록번호</span>
                                                    <span className="info-value">{activeBiz.corporate_registration_number || "-"}</span>
                                                </div>
                                            )}
                                            <div className="info-row">
                                                <span className="info-label">사업장 소재지</span>
                                                <span className="info-value">
                                                    {[activeBiz.business_address, activeBiz.business_address_detail].filter(Boolean).join(" ") || "-"}
                                                </span>
                                            </div>
                                            {activeBiz.business_type === "corporate" && (
                                                <div className="info-row">
                                                    <span className="info-label">본점 소재지</span>
                                                    <span className="info-value">
                                                        {[activeBiz.head_office_address, activeBiz.head_office_address_detail].filter(Boolean).join(" ") || "-"}
                                                    </span>
                                                </div>
                                            )}
                                            <div className="info-row">
                                                <span className="info-label">업태 / 종목</span>
                                                <span className="info-value">
                                                    {[activeBiz.business_category, activeBiz.business_item].filter(Boolean).join(" / ") || "-"}
                                                </span>
                                            </div>
                                            <div className="info-row">
                                                <span className="info-label">사업자등록증 사본</span>
                                                <span className="info-value">
                                                    {activeBiz.business_license_path ? (
                                                        <button type="button" className="mypage-link-btn" onClick={handleOpenLicense}>
                                                            등록된 파일 보기 ({activeBiz.business_license_filename || "사업자등록증"})
                                                        </button>
                                                    ) : (
                                                        "미첨부"
                                                    )}
                                                </span>
                                            </div>
                                            {activeBiz.business_verified_at && (
                                                <div className="info-row">
                                                    <span className="info-label">인증 완료 일시</span>
                                                    <span className="info-value">
                                                        {new Date(activeBiz.business_verified_at).toLocaleString("ko-KR")}
                                                    </span>
                                                </div>
                                            )}

                                            <div className="mypage-biz-card-actions">
                                                <button
                                                    type="button"
                                                    className="btn-mypage-edit-biz"
                                                    onClick={() => setIsEditingBiz(true)}
                                                >
                                                    <Edit3 size={15} /> 사업자 정보 수정 · 사업자등록증 재등록
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="info-card mypage-biz-form-wrap">
                                            <BusinessVerificationForm
                                                initialProfile={activeBiz}
                                                onSuccess={handleBizSaved}
                                                onCancel={activeBiz?.business_number ? () => setIsEditingBiz(false) : undefined}
                                                submitLabel={activeBiz?.business_number ? "수정 후 재인증 저장" : "사업자 정보 등록 및 인증"}
                                                showCoreChangeWarning={bizStatus === "verified"}
                                            />
                                        </div>
                                    )}
                                </>
                            )}
                        </section>
                    </div>
                ) : (
                    <div className="mypage-content">
                        {/* User Info Section */}
                        <section className="mypage-section">
                            <div className="section-title-row">
                                <h2 className="section-title">내 정보</h2>
                                <button
                                    type="button"
                                    className="mypage-quick-order-btn"
                                    onClick={() => nav("/orders")}
                                >
                                    <ShoppingBag size={14} /> 주문내역 보기
                                </button>
                            </div>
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
                                <div className="info-row">
                                    <span className="info-label">사업자 인증</span>
                                    <span className="info-value" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span className={`mypage-status-badge tone-${statusMeta.tone}`}>{statusMeta.label}</span>
                                        <button
                                            type="button"
                                            className="mypage-link-btn"
                                            onClick={() => setSearchParams({ tab: "business" })}
                                        >
                                            {bizStatus === "verified" ? "정보 관리" : "사업자 등록/인증하기"}
                                        </button>
                                    </span>
                                </div>
                                {(activeBiz.business_name || user.company_name) && (
                                    <div className="info-row">
                                        <span className="info-label">상호 / 업체명</span>
                                        <span className="info-value">{activeBiz.business_name || user.company_name}</span>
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

                        {/* Customer Estimate Inquiry List Section */}
                        <section className="mypage-section">
                            <div className="section-title-row">
                                <h2 className="section-title">내 시공 상담 및 견적 확인</h2>
                                <span className="count-badge">{estimates.length}건</span>
                            </div>

                            {loadingEst ? (
                                <div className="mypage-loading-sm">시공 견적 내역을 불러오는 중...</div>
                            ) : estimates.length === 0 ? (
                                <div className="empty-state">
                                    <div className="empty-icon"><FileText size={32} /></div>
                                    <p>접수된 시공 상담 및 견적 내역이 없습니다.</p>
                                    <button className="btn-go-estimate mt-2" onClick={() => nav('/estimate/request')}>
                                        견적문의 접수하기
                                    </button>
                                </div>
                            ) : (
                                <div className="mypage-estimate-list">
                                    {estimates.map(item => {
                                        const firstItem = item.selected_items && item.selected_items.length > 0 ? item.selected_items[0] : null;
                                        const matName = firstItem ? (firstItem.product_name || firstItem.name) : '선택 자재';
                                        const isConfirmed = Boolean(item.quote_confirmed || item.quote_confirmed_at || (item.status === '견적 안내' && Number(item.final_amount) > 0));
                                        const displayTotal = isConfirmed && item.final_amount && Number(item.final_amount) > 0 
                                          ? Number(item.final_amount) 
                                          : (isConfirmed && item.total && Number(item.total) > 0 ? Number(item.total) : 0);

                                        return (
                                            <div key={item.id} className="mypage-estimate-card" onClick={() => setSelectedEstimate(item)}>
                                                <div className="card-top font-mono">
                                                    <span>접수일: {new Date(item.created_at).toLocaleDateString('ko-KR')}</span>
                                                    <span className="est-no">[{item.estimate_no || item.id.substring(0, 8)}]</span>
                                                </div>
                                                <div className="card-mid">
                                                    <strong className="mat-title">{matName} {item.selected_items?.length > 1 ? `외 ${item.selected_items.length - 1}건` : ''}</strong>
                                                    <div className="badge-wrap">
                                                        {item.customer_response === 'approved' ? (
                                                            <span className="badge-status badge-approved"><CheckCircle2 size={12} /> 진행 요청 완료</span>
                                                        ) : item.customer_response === 'on_hold' ? (
                                                            <span className="badge-status badge-hold">고객 보류</span>
                                                        ) : (
                                                            <span className="badge-status badge-ready">{item.status || '상담 진행 중'}</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="card-bot">
                                                    <div className="location-text">현장: {item.site_address || '주소 미입력'} ({item.area_pyeong ? `${item.area_pyeong}평` : '-'})</div>
                                                    <div className="amount-text font-mono">
                                                        {isConfirmed && displayTotal > 0 ? `${displayTotal.toLocaleString()}원` : '견적 산정 중'}
                                                        <ChevronRight size={16} />
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </div>

            {/* Customer Quote Detail Modal */}
            {selectedEstimate && (
                <div className="customer-modal-overlay" onClick={() => setSelectedEstimate(null)}>
                    <div className="customer-modal-content" onClick={e => e.stopPropagation()}>
                        <div className="customer-modal-header">
                            <h2>시공 견적 상세서</h2>
                            <button className="btn-modal-close" onClick={() => setSelectedEstimate(null)}>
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
        </MainLayout>
    );
}
