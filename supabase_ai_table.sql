-- 구형 AI 상담 테이블 구조 참조용입니다. 운영 DB 권한은 supabase/migrations에서 관리합니다.

-- AI 상담 및 접수 기록을 저장할 테이블 생성
CREATE TABLE public.inquiries (
    id UUID DEFAULT extensions.uuid_generate_v4() PRIMARY KEY,
    session_id TEXT NOT NULL,
    name TEXT,
    phone TEXT,
    address TEXT,
    area TEXT,
    material_of_interest TEXT,
    inquiry_details TEXT,
    full_transcript JSONB,
    status TEXT DEFAULT '신규', -- 신규, 상담중, 견적완료, 시공완료, 보류
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 새 테이블은 기본적으로 접근을 차단합니다.
-- 통합 견적문의의 접수·조회·수정 정책은 restrict_inquiry_access 마이그레이션에서 관리합니다.
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
