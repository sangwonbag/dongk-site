// src/utils/purchasePolicy.js
// 전체 브랜드 및 카테고리 공통 판매가격 노출·구매 버튼 정책 유틸리티
import { isProductSoldOut } from './soldOutUtils.js';

/**
 * 숫자/문자열 가격에서 등록된 판매가격(원)을 안전하게 추출합니다.
 * 임의의 가격을 생성하지 않으며, 등록 가격이 없거나 0 이하이면 0을 반환합니다.
 */
export function parseRegisteredPrice(priceVal) {
  if (priceVal === undefined || priceVal === null || priceVal === '') return 0;
  if (typeof priceVal === 'number') {
    return Number.isFinite(priceVal) && priceVal > 0 ? Math.floor(priceVal) : 0;
  }
  const cleanStr = String(priceVal).replace(/[^\d.]/g, '');
  if (!cleanStr) return 0;
  const parsed = Number(cleanStr);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

/**
 * 상품에 등록된 실제 판매가격을 반환합니다.
 * 기존 정책으로 price가 0으로 마스킹되고 rawPrice/original_price에 원본 단가가 남아있는 경우도 복원합니다.
 */
export function getRegisteredProductPrice(product) {
  if (!product) return 0;
  const direct = parseRegisteredPrice(product.price);
  if (direct > 0) return direct;
  const raw = parseRegisteredPrice(product.rawPrice);
  if (raw > 0) return raw;
  const original = parseRegisteredPrice(product.original_price);
  if (original > 0) return original;
  return 0;
}

/**
 * 로그인 여부를 판별합니다.
 */
export function isLoggedInUser(user) {
  return Boolean(user && (user.isLoggedIn || user.id || user.username));
}

/**
 * 관리자/직원 여부를 판별합니다.
 */
export function isPrivilegedUser(user) {
  return Boolean(user && (user.role === 'admin' || user.role === 'staff'));
}

/**
 * 사업자 인증 완료 여부를 판별합니다.
 * 관리자·직원은 운영 테스트/업무 편의를 위해 인증 완료로 간주합니다.
 */
export function isBusinessVerifiedUser(user) {
  if (!isLoggedInUser(user)) return false;
  if (isPrivilegedUser(user)) return true;
  return user.business_verification_status === 'verified';
}

/**
 * 판매가격 표시 가능 여부:
 * - 비로그인: 항상 false ("가격문의" 표시, SEO 비노출 정책 유지)
 * - 로그인: 등록된 판매가격이 있는 상품만 true, 미등록(0원) 상품은 false ("가격문의" 유지)
 */
export function canDisplayProductPrice(product, user, hidePrice = false) {
  if (hidePrice || !product) return false;
  if (!isLoggedInUser(user)) return false;
  return getRegisteredProductPrice(product) > 0;
}

/**
 * 장바구니 담기 / 바로구매 버튼 표시 가능 여부:
 * - 품절 상품 제외
 * - 등록된 판매가격이 있는 모든 브랜드·카테고리 상품에 적용
 *   (비로그인 상태에서도 버튼은 통일 표시하고 클릭 시 로그인 유도,
 *    단가 미등록 상품은 가격문의 유지 및 견적문의 허용)
 */
export function canPurchaseProduct(product) {
  if (!product) return false;
  if (isProductSoldOut(product)) return false;
  return getRegisteredProductPrice(product) > 0;
}
