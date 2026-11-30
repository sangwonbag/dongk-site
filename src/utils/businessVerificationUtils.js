// src/utils/businessVerificationUtils.js
// 사업자등록번호 포맷/체크섬 검증, 상태 라벨, 구매 복귀 상태 저장 유틸리티

export const BUSINESS_STATUS_META = {
  unregistered: {
    code: 'unregistered',
    label: '미등록',
    tone: 'neutral',
    description: '구매를 진행하려면 사업자등록 정보를 등록하고 인증을 완료해 주세요.',
  },
  pending: {
    code: 'pending',
    label: '인증 대기',
    tone: 'warning',
    description: '사업자 정보가 접수되어 관리자 확인 대기 중입니다. 승인 완료 후 구매가 가능합니다.',
  },
  verified: {
    code: 'verified',
    label: '인증 완료',
    tone: 'success',
    description: '사업자 인증이 완료되어 모든 등록 상품의 바로구매 및 장바구니 주문이 가능합니다.',
  },
  rejected: {
    code: 'rejected',
    label: '인증 실패',
    tone: 'danger',
    description: '사업자 인증이 반려되었거나 확인에 실패했습니다. 정보를 확인 후 다시 등록해 주세요.',
  },
};

export function getBusinessStatusMeta(status) {
  return BUSINESS_STATUS_META[status] || BUSINESS_STATUS_META.unregistered;
}

export function extractDigits(value = '') {
  return String(value || '').replace(/\D/g, '');
}

/**
 * 사업자등록번호 자동 하이픈 포맷 (000-00-00000)
 */
export function formatBusinessNumber(value = '') {
  const digits = extractDigits(value).slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}

/**
 * 법인등록번호 자동 하이픈 포맷 (000000-0000000)
 */
export function formatCorporateNumber(value = '') {
  const digits = extractDigits(value).slice(0, 13);
  if (digits.length <= 6) return digits;
  return `${digits.slice(0, 6)}-${digits.slice(6)}`;
}

/**
 * 개업연월일 입력 포맷 (YYYY-MM-DD)
 */
export function formatOpeningDate(value = '') {
  const digits = extractDigits(value).slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

/**
 * 대한민국 국세청 사업자등록번호 10자리 체크섬 검증
 */
export function validateBusinessNumberChecksum(value = '') {
  const digits = extractDigits(value);
  if (digits.length !== 10) return false;
  if (/^(\d)\1{9}$/.test(digits)) return false;

  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(digits[i]) * weights[i];
  }
  sum += Math.floor((Number(digits[8]) * 5) / 10);
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(digits[9]);
}

/**
 * YYYY-MM-DD 유효 날짜 검증
 */
export function isValidDateYmd(value = '') {
  const str = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/**
 * 복수 입력 문자열/배열 파싱
 */
export function parseMultiValueList(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || '').trim()).filter(Boolean);
  }
  if (!value) return [];
  const raw = String(value).trim();
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || '').trim()).filter(Boolean);
      }
    } catch {
      // fallback to comma split
    }
  }
  return raw
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

// --- 구매 복귀 상태 저장 (인증 완료 후 선택 상품·수량·장바구니·배송방식 유지) ---
const PENDING_PURCHASE_KEY = 'dk_pending_purchase_flow';
export const SELECTED_CART_IDS_KEY = 'checkout_selected_cart_ids';

export function savePendingPurchaseFlow(flow) {
  try {
    if (!flow) return;
    sessionStorage.setItem(
      PENDING_PURCHASE_KEY,
      JSON.stringify({
        ...flow,
        savedAt: Date.now(),
      })
    );
  } catch (err) {
    console.warn('[BusinessVerification] Failed to save pending purchase flow:', err);
  }
}

export function getPendingPurchaseFlow() {
  try {
    const raw = sessionStorage.getItem(PENDING_PURCHASE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // 2시간 이상 지난 임시 상태는 만료 처리
    if (parsed?.savedAt && Date.now() - parsed.savedAt > 2 * 60 * 60 * 1000) {
      sessionStorage.removeItem(PENDING_PURCHASE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingPurchaseFlow() {
  try {
    sessionStorage.removeItem(PENDING_PURCHASE_KEY);
  } catch {
    // ignore
  }
}

export function saveSelectedCartIds(ids) {
  try {
    if (Array.isArray(ids) && ids.length > 0) {
      sessionStorage.setItem(SELECTED_CART_IDS_KEY, JSON.stringify(ids));
    } else {
      sessionStorage.removeItem(SELECTED_CART_IDS_KEY);
    }
  } catch {
    // ignore
  }
}

export function getSelectedCartIds() {
  try {
    const raw = sessionStorage.getItem(SELECTED_CART_IDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSelectedCartIds() {
  try {
    sessionStorage.removeItem(SELECTED_CART_IDS_KEY);
  } catch {
    // ignore
  }
}
