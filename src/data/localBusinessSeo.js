import { COMPANY_CONFIG } from "./companyConfig.js";

export const HOME_SEO_TITLE = "동경바닥재 | 하남 데코타일·장판·마루·벽지 유통 및 시공 상담";
export const HOME_SEO_DESCRIPTION = "경기 하남시 감북동 서하남로 37 동경바닥재. KCC, LX, 동신 등 바닥재·벽지 제품번호, 규격, 샘플북과 시공사례를 확인하고 자재·시공 무료 견적과 A/S 상담을 문의하세요.";
export const HOME_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "@id": "https://dkfloor.co.kr/#business",
  name: COMPANY_CONFIG.serviceName,
  legalName: COMPANY_CONFIG.companyName,
  alternateName: "DK Floor",
  url: "https://dkfloor.co.kr/",
  logo: "https://dkfloor.co.kr/dk-apple-touch-icon-transparent.png",
  description: HOME_SEO_DESCRIPTION,
  telephone: COMPANY_CONFIG.phone,
  address: {
    "@type": "PostalAddress",
    streetAddress: "서하남로 37 (감북동)",
    addressLocality: "하남시",
    addressRegion: "경기도",
    addressCountry: "KR"
  },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "07:00", closes: "18:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "07:00", closes: "12:00" }
  ]
};
