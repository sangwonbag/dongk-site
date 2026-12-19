import React, { useEffect, useState } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { getCookiePolicyText } from "../../data/termsText";
import { COMPANY_CONFIG } from "../../data/companyConfig";
import SEO from "../../components/seo/SEO";
import { readTrafficConsent, saveTrafficConsent, TRAFFIC_CONSENT_EVENT } from "../../lib/trafficPreferences";
import "../PrivacyPolicy/PrivacyPolicy.css";

export default function CookiePolicy() {
    const [trafficEnabled, setTrafficEnabled] = useState(false);
    const [trafficPreferenceError, setTrafficPreferenceError] = useState(false);
    const text = getCookiePolicyText(COMPANY_CONFIG);

    useEffect(() => {
        window.scrollTo(0, 0);
        setTrafficEnabled(readTrafficConsent(localStorage));
    }, []);

    return (
        <MainLayout>
            <SEO 
                title="쿠키 및 스토리지 정책 | 동경바닥재"
                description="동경바닥재 쿠키 및 브라우저 로컬 저장소 이용 정책 안내"
                canonical="https://dkfloor.co.kr/cookie-policy"
            />
            <div className="policy-page-container">
                <div className="policy-card">
                    <h1 className="policy-title">쿠키 및 스토리지 정책</h1>
                    <p className="policy-date">시행일자: 2026년 7월 1일</p>
                    <div className="policy-divider"></div>
                    <div className="policy-content">
                        <h3 className="policy-section-subtitle">선택 방문 통계</h3>
                        <p>동의한 브라우저 탭의 무작위 식별자, 유입 채널 유형, 조회 상품·페이지, 기록 시각 및 장바구니·견적·주문 전환 연결 정보를 최대 30일간 보관합니다. 통계에는 이름, 연락처, 상세 주소, 원본 검색어를 수집하지 않으며 주문 연결 정보는 제한된 통계 집계에만 사용됩니다. 방문 통계를 끄면 새 기록을 보관하지 않습니다. 견적문의와 주문은 통계를 끈 상태에서도 이용할 수 있습니다.</p>
                        <button type="button" onClick={() => {
                            try {
                                saveTrafficConsent(!trafficEnabled, localStorage, sessionStorage);
                                window.dispatchEvent(new Event(TRAFFIC_CONSENT_EVENT));
                                setTrafficEnabled(!trafficEnabled);
                                setTrafficPreferenceError(false);
                            } catch {
                                setTrafficPreferenceError(true);
                            }
                        }}>{trafficEnabled ? "방문 통계 끄기" : "방문 통계 켜기"}</button>
                        {trafficPreferenceError && <p role="status">설정을 저장할 수 없습니다. 브라우저의 저장소 설정을 확인해 주세요.</p>}
                        {text.split("\n\n").map((paragraph, idx) => {
                            const trimmed = paragraph.trim();
                            if (trimmed.startsWith("-") || trimmed.includes("\n-")) {
                                return (
                                    <ul key={idx} className="policy-list">
                                        {trimmed.split("\n").map((item, itemIdx) => (
                                            <li key={itemIdx}>{item.replace(/^-\s*/, "")}</li>
                                        ))}
                                    </ul>
                                );
                            }
                            if (/^(제\d+조|\d+\.)/.test(trimmed)) {
                                return <h3 key={idx} className="policy-section-subtitle">{trimmed}</h3>;
                            }
                            return <p key={idx} className="policy-text-p">{trimmed}</p>;
                        })}
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}

