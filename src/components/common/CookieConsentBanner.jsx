import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, X } from "lucide-react";
import "./CookieConsentBanner.css";

import { COOKIE_CONSENT_KEY, TRAFFIC_CONSENT_EVENT, saveTrafficConsent } from "../../lib/trafficPreferences";

export default function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    try {
      const consent = localStorage.getItem(COOKIE_CONSENT_KEY);
      const pref = consent ? JSON.parse(consent) : null;
      if (!pref || (pref.trafficVersion !== 3 && pref.analytics !== false)) {
        // Show banner after brief delay to avoid layout shift
        const timer = setTimeout(() => setIsVisible(true), 800);
        return () => clearTimeout(timer);
      }
    } catch {
      // Storage access disabled or in private browsing
    }
  }, []);

  const handleConsent = (allAccepted = true) => {
    try {
      saveTrafficConsent(allAccepted, localStorage, sessionStorage);
      window.dispatchEvent(new Event(TRAFFIC_CONSENT_EVENT));
    } catch {
      // Ignore
    }
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div 
      className="cookie-banner-wrapper" 
      role="region" 
      aria-label="쿠키 및 데이터 저장 동의 안내"
    >
      <div className="cookie-banner-content">
        <div className="cookie-banner-icon" aria-hidden="true">
          <ShieldCheck size={24} color="#D4AF37" />
        </div>
        <div className="cookie-banner-text">
          <p className="cookie-banner-title">
            동경바닥재는 원활한 서비스 제공을 위해 필수 쿠키 및 로컬 저장소를 사용합니다.
          </p>
          <p className="cookie-banner-desc">
            필수 항목은 로그인과 장바구니에 사용됩니다. 방문 통계에 동의하면 무작위 탭 식별자, 유입 채널 유형, 조회 상품·페이지, 장바구니 및 견적·주문 전환 연결 정보를 최대 30일 보관합니다. 이름, 연락처, 상세 주소, 원본 검색어는 방문 통계에 수집하지 않습니다.{" "}
            <Link to="/cookie-policy" className="cookie-link">
              쿠키정책 보기
            </Link>
          </p>
        </div>
        <div className="cookie-banner-actions">
          <button 
            type="button" 
            className="cookie-btn-secondary" 
            onClick={() => handleConsent(false)}
          >
            필수 항목만 수락
          </button>
          <button 
            type="button" 
            className="cookie-btn-primary" 
            onClick={() => handleConsent(true)}
          >
            필수 및 방문 통계 수락
          </button>
          <button 
            type="button" 
            className="cookie-btn-close" 
            onClick={() => handleConsent(false)}
            aria-label="쿠키 안내 닫기"
          >
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

