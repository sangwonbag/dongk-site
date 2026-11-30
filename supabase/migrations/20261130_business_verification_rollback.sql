-- 20261130_business_verification_rollback.sql
-- 사업자 인증 마이그레이션 롤백 스크립트
-- 기존 회원정보(profiles 기본 컬럼), 상품, 가격, 재고, LOT, 주문내역, 시공사례 데이터는 일체 삭제하지 않습니다.

-- 1. 인증 상태 변조 방지 트리거 및 함수 제거
DROP TRIGGER IF EXISTS trg_prevent_user_verification_status_tampering ON public.profiles;
DROP FUNCTION IF EXISTS public.prevent_user_verification_status_tampering();

-- 2. Storage RLS 정책 제거 (업로드된 파일 자체는 보존)
DROP POLICY IF EXISTS "Business license owner read" ON storage.objects;

-- 3. 감사 이력 테이블 제거 (필요 시 사전 백업 후 실행)
DROP TABLE IF EXISTS public.business_verification_logs;

-- 4. 인덱스 및 제약조건 제거
DROP INDEX IF EXISTS idx_profiles_business_verification_status;
DROP INDEX IF EXISTS idx_profiles_business_number;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_business_type_check,
  DROP CONSTRAINT IF EXISTS profiles_business_verification_status_check;

-- 5. 신규 추가된 사업자 인증 전용 컬럼 제거 (기존 business_number, company_name 등 기본 컬럼은 보존)
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS business_type,
  DROP COLUMN IF EXISTS business_name,
  DROP COLUMN IF EXISTS representative_name,
  DROP COLUMN IF EXISTS opening_date,
  DROP COLUMN IF EXISTS corporate_registration_number,
  DROP COLUMN IF EXISTS business_address,
  DROP COLUMN IF EXISTS business_address_detail,
  DROP COLUMN IF EXISTS head_office_address,
  DROP COLUMN IF EXISTS head_office_address_detail,
  DROP COLUMN IF EXISTS business_category,
  DROP COLUMN IF EXISTS business_item,
  DROP COLUMN IF EXISTS business_license_path,
  DROP COLUMN IF EXISTS business_license_filename,
  DROP COLUMN IF EXISTS business_verification_status,
  DROP COLUMN IF EXISTS business_verified_at,
  DROP COLUMN IF EXISTS business_registered_at,
  DROP COLUMN IF EXISTS business_updated_at,
  DROP COLUMN IF EXISTS business_privacy_agreed_at,
  DROP COLUMN IF EXISTS business_rejection_reason,
  DROP COLUMN IF EXISTS business_nts_status;
