import React, { useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { getPrivacyPolicyFullText } from "../../data/termsText";
import { COMPANY_CONFIG } from "../../data/companyConfig";
import SEO from "../../components/seo/SEO";
import "./PrivacyPolicy.css";

export default function PrivacyPolicy() {
    const text = getPrivacyPolicyFullText(COMPANY_CONFIG);

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    return (
        <MainLayout>
            <SEO 
                title="개인정보 처리방침 | 동경바닥재"
                description="동경바닥재 개인정보 처리방침 안내"
                canonical="https://dkfloor.co.kr/privacy-policy"
            />
            <div className="policy-page-container">
                <div className="policy-card">
                    <h1 className="policy-title">개인정보 처리방침</h1>
                    <p className="policy-date">시행일자: 2026년 7월 1일</p>
                    <div className="policy-divider"></div>
                    <div className="policy-content">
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
                            // Header styled paragraphs (e.g. 제1조 또는 1. 수집 목적)
                            if (/^제\d+조/.test(trimmed) || /^\d+\./.test(trimmed)) {
                                return <h3 key={idx} className="policy-section-subtitle">{trimmed}</h3>;
                            }
                            return <p key={idx} className="policy-text-p">{trimmed}</p>;
                        })}
                        <h3 className="policy-section-subtitle">온라인 자재 주문의 사업자등록증 확인</h3>
                        <p className="policy-text-p">온라인 자재 주문 신청자의 사업자등록증 양식을 확인하기 위해 제출 파일에서 문서 제목, 사업자등록번호, 상호, 대표자명, 사업장 소재지를 자동으로 읽습니다. 파일과 읽어낸 내용은 확인이 끝난 뒤 저장하지 않으며, 계정에는 확인 완료 여부와 확인 시각만 주문 자격 관리 목적으로 계정 유지 기간 동안 보관합니다. 제출하지 않아도 상품 조회와 견적문의는 이용할 수 있으나 온라인 자재 주문은 이용할 수 없습니다.</p>
                    </div>
                </div>
            </div>
        </MainLayout>
    );
}
