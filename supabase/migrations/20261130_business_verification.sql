-- 20261130_business_verification.sql
-- 동경바닥재 사업자 인증 시스템 스키마 확장, 감사 로그 테이블, Private Storage 및 RLS 보안 정책
-- 기존 profiles 테이블을 재활용하여 중복 회원 테이블을 생성하지 않습니다.

-- 1. profiles 테이블에 사업자 정보 및 인증 상태 컬럼 추가
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS business_type text,
  ADD COLUMN IF NOT EXISTS business_number text,
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS representative_name text,
  ADD COLUMN IF NOT EXISTS opening_date text,
  ADD COLUMN IF NOT EXISTS corporate_registration_number text,
  ADD COLUMN IF NOT EXISTS business_address text,
  ADD COLUMN IF NOT EXISTS business_address_detail text,
  ADD COLUMN IF NOT EXISTS head_office_address text,
  ADD COLUMN IF NOT EXISTS head_office_address_detail text,
  ADD COLUMN IF NOT EXISTS business_category text,
  ADD COLUMN IF NOT EXISTS business_item text,
  ADD COLUMN IF NOT EXISTS business_license_path text,
  ADD COLUMN IF NOT EXISTS business_license_filename text,
  ADD COLUMN IF NOT EXISTS business_verification_status text NOT NULL DEFAULT 'unregistered',
  ADD COLUMN IF NOT EXISTS business_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS business_registered_at timestamptz,
  ADD COLUMN IF NOT EXISTS business_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS business_privacy_agreed_at timestamptz,
  ADD COLUMN IF NOT EXISTS business_rejection_reason text,
  ADD COLUMN IF NOT EXISTS business_nts_status text;

-- 2. 제약조건 (중복 실행 안전)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_business_type_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_business_type_check
      CHECK (business_type IS NULL OR business_type IN ('individual', 'corporate'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_business_verification_status_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_business_verification_status_check
      CHECK (business_verification_status IN ('unregistered', 'pending', 'verified', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_business_verification_status
  ON public.profiles (business_verification_status);

CREATE INDEX IF NOT EXISTS idx_profiles_business_number
  ON public.profiles (business_number);

-- 3. 일반 회원이 클라이언트에서 직접 business_verification_status / business_verified_at을 조작하지 못하도록 방어 트리거
CREATE OR REPLACE FUNCTION public.prevent_user_verification_status_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  -- service_role(서버 API) 및 postgres 관리자 세션은 허용
  IF jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  -- 일반 클라이언트가 인증 상태를 임의로 변경하려는 시도 차단
  IF NEW.business_verification_status IS DISTINCT FROM OLD.business_verification_status
     OR NEW.business_verified_at IS DISTINCT FROM OLD.business_verified_at
     OR NEW.business_rejection_reason IS DISTINCT FROM OLD.business_rejection_reason THEN
    RAISE EXCEPTION '사업자 인증 상태는 서버 인증 절차 또는 관리자 승인을 통해서만 변경할 수 있습니다.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_verification_status_tampering ON public.profiles;
CREATE TRIGGER trg_prevent_user_verification_status_tampering
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_user_verification_status_tampering();

-- 4. 사업자 인증 및 관리자 승인/반려 감사 이력 테이블
CREATE TABLE IF NOT EXISTS public.business_verification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  previous_status text,
  new_status text NOT NULL,
  actor_id uuid,
  actor_role text NOT NULL DEFAULT 'user',
  actor_name text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_biz_logs_user_id_created
  ON public.business_verification_logs (user_id, created_at DESC);

ALTER TABLE public.business_verification_logs ENABLE ROW LEVEL SECURITY;

-- 일반 회원은 자신의 이력만 조회 가능, 쓰기는 service_role(서버 API) 전용
DROP POLICY IF EXISTS "Users can view own business verification logs" ON public.business_verification_logs;
CREATE POLICY "Users can view own business verification logs"
  ON public.business_verification_logs
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all business verification logs" ON public.business_verification_logs;
CREATE POLICY "Admins can view all business verification logs"
  ON public.business_verification_logs
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

-- 5. profiles 테이블 RLS 정책 보강 (자신의 정보만 조회·수정, 관리자는 전체 조회)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
  ON public.profiles
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

DROP POLICY IF EXISTS "Users can update own profile safely" ON public.profiles;
CREATE POLICY "Users can update own profile safely"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 6. 사업자등록증 Private Storage 버킷 생성 (Public 접근 불가, Signed URL 전용)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-licenses',
  'business-licenses',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'application/pdf'];

-- Storage RLS: 공개 SELECT 정책을 두지 않으며, 본인 폴더 또는 관리자만 제한적 접근
DROP POLICY IF EXISTS "Business license owner read" ON storage.objects;
CREATE POLICY "Business license owner read"
  ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'business-licenses'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
      )
    )
  );
