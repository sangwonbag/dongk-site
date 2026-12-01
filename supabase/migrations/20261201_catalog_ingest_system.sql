-- 20261201_catalog_ingest_system.sql
-- 동경바닥재 카탈로그 자동등록 시스템 DB 마이그레이션
-- 기존 상품(products), 가격, 재고, LOT, 거래내역(orders), 회원정보(profiles)는 일체 삭제/변경하지 않습니다.

-- 1. 비공개 수신함 Storage 버킷 (dk-catalog-inbox) — 기존 버킷이 있으면 그대로 유지
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dk-catalog-inbox',
  'dk-catalog-inbox',
  false,
  524288000, -- 500MB
  ARRAY['application/zip', 'application/x-zip-compressed', 'application/pdf', 'application/octet-stream']
)
ON CONFLICT (id) DO NOTHING;

-- 2. 카탈로그 추출 공개 자산 버킷 (catalog-assets) — 승인 후 상품 썸네일/상세/샘플북 PDF 저장
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'catalog-assets',
  'catalog-assets',
  true,
  104857600, -- 100MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 104857600;

-- Storage RLS: dk-catalog-inbox는 관리자만 업로드/조회/삭제 가능
DROP POLICY IF EXISTS "Admin only access dk-catalog-inbox" ON storage.objects;
CREATE POLICY "Admin only access dk-catalog-inbox"
  ON storage.objects
  FOR ALL
  USING (
    bucket_id = 'dk-catalog-inbox'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  )
  WITH CHECK (
    bucket_id = 'dk-catalog-inbox'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

-- Storage RLS: catalog-assets는 누구나 조회 가능, 관리자만 쓰기 가능
DROP POLICY IF EXISTS "Public read catalog-assets" ON storage.objects;
CREATE POLICY "Public read catalog-assets"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'catalog-assets');

DROP POLICY IF EXISTS "Admin write catalog-assets" ON storage.objects;
CREATE POLICY "Admin write catalog-assets"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'catalog-assets'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

-- 3. 카탈로그 자동등록 작업 테이블 (중복 방지, 미리보기, 승인, 실패 재시도 지원)
CREATE TABLE IF NOT EXISTS public.catalog_ingest_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('zip', 'pdf')),
  file_size bigint NOT NULL DEFAULT 0,
  file_sha256 text NOT NULL,
  storage_path text NOT NULL,
  category text,
  brand text,
  series text,
  status text NOT NULL DEFAULT 'uploaded'
    CHECK (status IN ('uploaded', 'analyzing', 'preview_ready', 'approving', 'completed', 'failed')),
  total_items integer NOT NULL DEFAULT 0,
  new_items_count integer NOT NULL DEFAULT 0,
  duplicate_items_count integer NOT NULL DEFAULT 0,
  samplebook_included boolean NOT NULL DEFAULT false,
  preview_payload jsonb,
  result_summary jsonb,
  error_message text,
  retry_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name text,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_catalog_ingest_jobs_sha256
  ON public.catalog_ingest_jobs (file_sha256);

CREATE INDEX IF NOT EXISTS idx_catalog_ingest_jobs_status_created
  ON public.catalog_ingest_jobs (status, created_at DESC);

ALTER TABLE public.catalog_ingest_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manage catalog_ingest_jobs" ON public.catalog_ingest_jobs;
CREATE POLICY "Admin manage catalog_ingest_jobs"
  ON public.catalog_ingest_jobs
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

-- 4. 자동등록 샘플북 테이블 (기존 samplebooks.db.js와 병합 표시)
CREATE TABLE IF NOT EXISTS public.catalog_samplebooks (
  id text PRIMARY KEY,
  brand text NOT NULL,
  category text NOT NULL,
  title text NOT NULL,
  description text,
  cover_url text,
  pdf_url text,
  pages jsonb DEFAULT '[]'::jsonb,
  source_job_id uuid REFERENCES public.catalog_ingest_jobs(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.catalog_samplebooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active catalog_samplebooks" ON public.catalog_samplebooks;
CREATE POLICY "Public read active catalog_samplebooks"
  ON public.catalog_samplebooks
  FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Admin manage catalog_samplebooks" ON public.catalog_samplebooks;
CREATE POLICY "Admin manage catalog_samplebooks"
  ON public.catalog_samplebooks
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

-- 5. 미확정 가격(가격문의 / 0원) 상품의 0원 주문·결제 서버 측 원천 차단 트리거
CREATE OR REPLACE FUNCTION public.prevent_zero_price_order()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'orders' THEN
    IF COALESCE(NEW.total_amount, 0) <= 0 THEN
      RAISE EXCEPTION '가격이 확정되지 않은 상품(0원/가격문의)은 주문·결제할 수 없습니다. 견적문의를 이용해 주세요.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'order_items' THEN
    IF COALESCE(NEW.unit_price, 0) <= 0 THEN
      RAISE EXCEPTION '가격문의(미확정 가격) 상품은 0원으로 주문할 수 없습니다.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_prevent_zero_price_orders ON public.orders;
    CREATE TRIGGER trg_prevent_zero_price_orders
      BEFORE INSERT ON public.orders
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_zero_price_order();
  END IF;

  IF to_regclass('public.order_items') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_prevent_zero_price_order_items ON public.order_items;
    CREATE TRIGGER trg_prevent_zero_price_order_items
      BEFORE INSERT ON public.order_items
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_zero_price_order();
  END IF;
END
$$;
