// api/catalog-ingest.js
// 카탈로그 자동등록 시스템 백엔드 API
// - 관리자 인증 검증 (Bearer JWT 또는 profiles admin 검증)
// - dk-catalog-inbox 비공개 버킷 TUS 재개 업로드 세션 발급
// - ZIP 경로 조작(Zip Slip) 차단 + manifest.json/products.csv 자동 분석
// - 기존 상품 가격/재고/LOT/거래내역 보호 (신규 미등록 상품만 추가, 미확정 가격 = 0 가격문의)
// - 원본 PDF + 표지 이미지로 샘플북 자동 등록 + 실패 작업 재시도
import { createClient } from '@supabase/supabase-js';
import JSZip from 'jszip';
import dotenv from 'dotenv';
import { analyzeCatalogZip, isSafeZipEntryPath, getExtension } from '../src/utils/catalogZipParser.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

const INBOX_BUCKET = 'dk-catalog-inbox';
const ASSETS_BUCKET = 'catalog-assets';
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // 500MB
const ALLOWED_EXT = new Set(['zip', 'pdf']);

function getSupabaseConfig() {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('서버의 Supabase 서비스 키 설정이 누락되었습니다.');
  }
  return { supabaseUrl, serviceRoleKey };
}

function getSupabaseAdmin() {
  const { supabaseUrl, serviceRoleKey } = getSupabaseConfig();
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getHeader(req, name) {
  const lower = name.toLowerCase();
  return req.headers?.[lower] || req.headers?.[name] || '';
}

async function verifyAdminRequest(req, supabaseAdmin) {
  const authHeader = String(getHeader(req, 'authorization') || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { data: userData, error: authErr } = await supabaseAdmin.auth.getUser(token);
      if (!authErr && userData?.user?.id) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('id, username, name, role')
          .eq('id', userData.user.id)
          .in('role', ['admin', 'staff'])
          .maybeSingle();
        if (profile) return { ok: true, admin: profile };
      }
    }
  }

  const adminId = String(getHeader(req, 'x-admin-user-id') || getHeader(req, 'x-user-id') || '').trim();
  const adminUsername = String(getHeader(req, 'x-admin-username') || getHeader(req, 'x-username') || '').trim();
  if (!adminId || !adminUsername) {
    return { ok: false, status: 401, error: '관리자 인증 정보가 필요합니다.' };
  }

  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('id, username, name, role')
    .eq('id', adminId)
    .eq('username', adminUsername)
    .in('role', ['admin', 'staff'])
    .maybeSingle();

  if (error || !profile) {
    return { ok: false, status: 403, error: '관리자 권한이 없는 요청입니다.' };
  }
  return { ok: true, admin: profile };
}

function sanitizeFileName(name = '') {
  return String(name || 'catalog')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

function guessContentType(filePath = '') {
  const ext = getExtension(filePath);
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'pdf') return 'application/pdf';
  return 'application/octet-stream';
}

async function fetchExistingProductKeys(supabaseAdmin) {
  const keys = new Set();
  try {
    const { data } = await supabaseAdmin
      .from('products')
      .select('slug, code, brand')
      .limit(10000);
    for (const row of data || []) {
      if (row.slug) keys.add(String(row.slug).toLowerCase());
      if (row.code) {
        const c = String(row.code).replace(/\s+/g, '').toUpperCase();
        keys.add(c);
        if (row.brand) keys.add(`${String(row.brand).trim().toLowerCase()}::${c}`);
      }
    }
  } catch {
    // ignore if products query fails
  }
  return keys;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-Admin-User-Id, X-Admin-Username, X-User-Id, X-Username'
  );

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const { supabaseUrl } = getSupabaseConfig();
    const supabaseAdmin = getSupabaseAdmin();
    const auth = await verifyAdminRequest(req, supabaseAdmin);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, error: auth.error });
    }
    const admin = auth.admin;

    // GET: 작업 목록 조회
    if (req.method === 'GET') {
      const { data: jobs, error } = await supabaseAdmin
        .from('catalog_ingest_jobs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        return res.status(200).json({
          success: true,
          jobs: [],
          warning: 'catalog_ingest_jobs 테이블이 아직 생성되지 않았습니다. 마이그레이션 SQL을 실행해 주세요.',
        });
      }
      return res.status(200).json({ success: true, jobs: jobs || [] });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || '');

    // Action 1: TUS 재개 가능 업로드 세션 생성 (dk-catalog-inbox 비공개 버킷)
    if (action === 'create-tus-session') {
      const fileName = String(body.fileName || '').trim();
      const fileSize = Number(body.fileSize || 0);
      const fileSha256 = String(body.fileSha256 || '').trim().toLowerCase();
      const ext = getExtension(fileName);

      if (!ALLOWED_EXT.has(ext)) {
        return res.status(400).json({
          success: false,
          error: 'PDF 또는 ZIP 파일만 업로드할 수 있습니다.',
        });
      }
      if (fileSize <= 0 || fileSize > MAX_UPLOAD_BYTES) {
        return res.status(400).json({
          success: false,
          error: '파일 크기는 1바이트 이상, 최대 500MB 이하여야 합니다.',
        });
      }

      // 동일 SHA-256 중복 완료 작업 검사
      if (fileSha256 && !body.allowDuplicate) {
        const { data: dupJob } = await supabaseAdmin
          .from('catalog_ingest_jobs')
          .select('id, file_name, status, created_at')
          .eq('file_sha256', fileSha256)
          .eq('status', 'completed')
          .limit(1)
          .maybeSingle();

        if (dupJob) {
          return res.status(409).json({
            success: false,
            code: 'DUPLICATE_CATALOG_FILE',
            existingJob: dupJob,
            error: `동일한 파일(${dupJob.file_name})이 이미 등록 완료되어 있습니다. 중복 등록을 방지했습니다.`,
          });
        }
      }

      const safeName = sanitizeFileName(fileName);
      const storagePath = `inbox/${new Date().toISOString().slice(0, 10)}/${Date.now()}-${safeName}`;

      // 단기 서명 업로드 URL(소용량 폴백) + TUS 엔드포인트 정보 반환
      const { data: signedUpload } = await supabaseAdmin.storage
        .from(INBOX_BUCKET)
        .createSignedUploadUrl(storagePath);

      const { data: jobRow, error: jobErr } = await supabaseAdmin
        .from('catalog_ingest_jobs')
        .insert({
          file_name: fileName,
          file_type: ext,
          file_size: fileSize,
          file_sha256: fileSha256 || `unhashed-${Date.now()}`,
          storage_path: storagePath,
          status: 'uploaded',
          created_by: admin.id,
          created_by_name: admin.name || admin.username,
        })
        .select('*')
        .single();

      if (jobErr) {
        return res.status(500).json({
          success: false,
          error: '작업 레코드 생성 실패: catalog_ingest_jobs 마이그레이션 적용 여부를 확인하세요.',
        });
      }

      return res.status(200).json({
        success: true,
        job: jobRow,
        tus: {
          endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
          bucketName: INBOX_BUCKET,
          objectName: storagePath,
          signedUploadUrl: signedUpload?.signedUrl || null,
          uploadToken: signedUpload?.token || null,
        },
      });
    }

    // Action 2: 업로드 완료 후 서버 측 ZIP/PDF 분석 및 미리보기 생성
    if (action === 'analyze') {
      const jobId = String(body.jobId || '').trim();
      if (!jobId) {
        return res.status(400).json({ success: false, error: 'jobId가 필요합니다.' });
      }

      const { data: job, error: fetchErr } = await supabaseAdmin
        .from('catalog_ingest_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (fetchErr || !job) {
        return res.status(404).json({ success: false, error: '작업을 찾을 수 없습니다.' });
      }

      await supabaseAdmin
        .from('catalog_ingest_jobs')
        .update({ status: 'analyzing', error_message: null, updated_at: new Date().toISOString() })
        .eq('id', jobId);

      try {
        let preview;
        if (job.file_type === 'zip') {
          const { data: blobData, error: dlErr } = await supabaseAdmin.storage
            .from(INBOX_BUCKET)
            .download(job.storage_path);

          if (dlErr || !blobData) {
            throw new Error('dk-catalog-inbox에서 업로드된 ZIP 파일을 다운로드하지 못했습니다.');
          }

          const arrBuf = await blobData.arrayBuffer();
          const existingKeys = await fetchExistingProductKeys(supabaseAdmin);
          preview = await analyzeCatalogZip(arrBuf, existingKeys);
        } else {
          // 단일 PDF 업로드: 샘플북 자동등록 전용 미리보기 생성
          const baseTitle = job.file_name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
          preview = {
            source_name: job.file_name,
            category: body.category || '데코타일',
            brand: body.brand || '기타',
            series: body.series || baseTitle,
            families: [],
            collections: [],
            total_items: 0,
            new_items_count: 0,
            duplicate_items_count: 0,
            matched_thumbnails: 0,
            matched_details: 0,
            common_descriptions: [],
            common_cautions: [],
            samplebook: {
              included: true,
              pdf_entry: job.storage_path,
              cover_entry: null,
              title: baseTitle,
            },
            products: [],
          };
        }

        const { data: updatedJob } = await supabaseAdmin
          .from('catalog_ingest_jobs')
          .update({
            status: 'preview_ready',
            category: preview.category,
            brand: preview.brand,
            series: preview.series,
            total_items: preview.total_items,
            new_items_count: preview.new_items_count,
            duplicate_items_count: preview.duplicate_items_count,
            samplebook_included: Boolean(preview.samplebook?.included),
            preview_payload: preview,
            error_message: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', jobId)
          .select('*')
          .single();

        return res.status(200).json({
          success: true,
          job: updatedJob,
          preview,
        });
      } catch (analyzeErr) {
        await supabaseAdmin
          .from('catalog_ingest_jobs')
          .update({
            status: 'failed',
            error_message: analyzeErr.message || 'ZIP/PDF 분석 중 오류 발생',
            updated_at: new Date().toISOString(),
          })
          .eq('id', jobId);
        return res.status(400).json({
          success: false,
          error: analyzeErr.message || 'ZIP/PDF 분석에 실패했습니다.',
        });
      }
    }

    // Action 3: 관리자 승인 -> 신규 상품 안전 등록 + 샘플북 자동 등록
    if (action === 'approve' || action === 'retry') {
      const jobId = String(body.jobId || '').trim();
      if (!jobId) return res.status(400).json({ success: false, error: 'jobId가 필요합니다.' });

      const { data: job, error: jErr } = await supabaseAdmin
        .from('catalog_ingest_jobs')
        .select('*')
        .eq('id', jobId)
        .single();

      if (jErr || !job) {
        return res.status(404).json({ success: false, error: '작업을 찾을 수 없습니다.' });
      }
      if (job.status === 'completed') {
        return res.status(409).json({ success: false, error: '이미 승인 및 등록이 완료된 작업입니다.' });
      }

      const nextRetryCount = action === 'retry' ? (job.retry_count || 0) + 1 : job.retry_count || 0;
      await supabaseAdmin
        .from('catalog_ingest_jobs')
        .update({
          status: 'approving',
          retry_count: nextRetryCount,
          error_message: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId);

      try {
        const preview = job.preview_payload;
        if (!preview) {
          throw new Error('미리보기 분석 데이터가 없습니다. 먼저 분석을 실행해 주세요.');
        }

        const assetPrefix = `${sanitizeFileName(preview.brand || 'brand')}/${sanitizeFileName(preview.series || job.id)}`.toLowerCase();
        const uploadedUrlCache = new Map();

        let zipObj = null;
        if (job.file_type === 'zip') {
          const { data: blobData, error: dlErr } = await supabaseAdmin.storage
            .from(INBOX_BUCKET)
            .download(job.storage_path);
          if (dlErr || !blobData) throw new Error('원본 ZIP 파일을 불러오지 못했습니다.');
          zipObj = await JSZip.loadAsync(await blobData.arrayBuffer());
        }

        const uploadZipEntryToAssets = async (entryPath) => {
          if (!entryPath || !zipObj) return null;
          if (uploadedUrlCache.has(entryPath)) return uploadedUrlCache.get(entryPath);
          if (!isSafeZipEntryPath(entryPath)) throw new Error(`안전하지 않은 ZIP 경로 차단: ${entryPath}`);

          const file = zipObj.file(entryPath);
          if (!file) return null;

          const buf = await file.async('nodebuffer');
          const destPath = `${assetPrefix}/${entryPath}`;
          const contentType = guessContentType(entryPath);

          const { error: upErr } = await supabaseAdmin.storage
            .from(ASSETS_BUCKET)
            .upload(destPath, buf, { contentType, upsert: true });

          if (upErr) throw new Error(`자산 업로드 실패(${entryPath}): ${upErr.message}`);

          const { data: pubData } = supabaseAdmin.storage.from(ASSETS_BUCKET).getPublicUrl(destPath);
          const pubUrl = pubData?.publicUrl || null;
          if (pubUrl) uploadedUrlCache.set(entryPath, pubUrl);
          return pubUrl;
        };

        // 1. 신규 상품만 안전 삽입 (기존 상품 가격·재고·LOT·거래내역 절대 미변경!)
        const existingKeys = await fetchExistingProductKeys(supabaseAdmin);
        let insertedCount = 0;
        let skippedDuplicates = 0;

        for (const p of preview.products || []) {
          const codeKey = String(p.code || '').replace(/\s+/g, '').toUpperCase();
          const brandCodeKey = `${String(p.brand || '').trim().toLowerCase()}::${codeKey}`;
          if (existingKeys.has(p.slug) || existingKeys.has(codeKey) || existingKeys.has(brandCodeKey)) {
            skippedDuplicates += 1;
            continue;
          }

          const thumbUrl = await uploadZipEntryToAssets(p.thumbnail_entry);
          const detailUrls = [];
          for (const d of p.detail_entries || []) {
            const u = await uploadZipEntryToAssets(d);
            if (u) detailUrls.push(u);
          }

          const insertPayload = {
            slug: p.slug,
            code: p.code,
            name: p.name,
            brand: p.brand,
            category: p.category,
            line: p.series || p.line,
            pattern: p.collection || null,
            thickness: p.thickness || null,
            spec: p.spec || null,
            // 미확정 가격은 0원(가격문의)으로 설정 — 임의 가격 생성 금지
            price: p.price_status === 'inquiry' ? 0 : (Number(p.price) || 0),
            image_url: thumbUrl,
            thumbnail: thumbUrl,
            images: detailUrls,
            active: true,
            is_active: true,
          };

          const { error: insErr } = await supabaseAdmin.from('products').insert(insertPayload);
          if (!insErr) {
            insertedCount += 1;
            existingKeys.add(p.slug);
            existingKeys.add(codeKey);
            existingKeys.add(brandCodeKey);
          }
        }

        // 2. 원본 PDF 및 표지 이미지로 샘플북 자동 등록
        let samplebookRegistered = false;
        if (preview.samplebook?.included) {
          let pdfUrl = null;
          let coverUrl = null;

          if (job.file_type === 'zip') {
            pdfUrl = await uploadZipEntryToAssets(preview.samplebook.pdf_entry);
            coverUrl = await uploadZipEntryToAssets(preview.samplebook.cover_entry);
          } else {
            const { data: pdfBlob } = await supabaseAdmin.storage.from(INBOX_BUCKET).download(job.storage_path);
            if (pdfBlob) {
              const destPdf = `${assetPrefix}/${sanitizeFileName(job.file_name)}`;
              await supabaseAdmin.storage
                .from(ASSETS_BUCKET)
                .upload(destPdf, Buffer.from(await pdfBlob.arrayBuffer()), {
                  contentType: 'application/pdf',
                  upsert: true,
                });
              pdfUrl = supabaseAdmin.storage.from(ASSETS_BUCKET).getPublicUrl(destPdf)?.data?.publicUrl || null;
            }
          }

          const sbId = `auto-${sanitizeFileName(preview.brand)}-${sanitizeFileName(preview.series || job.id)}`.toLowerCase();
          const { error: sbErr } = await supabaseAdmin.from('catalog_samplebooks').upsert({
            id: sbId,
            brand: preview.brand || '기타',
            category: preview.category || '데코타일',
            title: preview.samplebook.title || `${preview.brand} ${preview.series}`.trim(),
            description: `${preview.brand} ${preview.series} 공식 카탈로그 샘플북`,
            cover_url: coverUrl,
            pdf_url: pdfUrl,
            source_job_id: job.id,
            is_active: true,
            updated_at: new Date().toISOString(),
          });
          if (!sbErr) samplebookRegistered = true;
        }

        const resultSummary = {
          inserted_products: insertedCount,
          skipped_duplicates: skippedDuplicates,
          samplebook_registered: samplebookRegistered,
          approved_at: new Date().toISOString(),
        };

        const { data: finalJob } = await supabaseAdmin
          .from('catalog_ingest_jobs')
          .update({
            status: 'completed',
            result_summary: resultSummary,
            approved_by: admin.id,
            approved_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', jobId)
          .select('*')
          .single();

        return res.status(200).json({
          success: true,
          job: finalJob,
          result: resultSummary,
          message: `신규 상품 ${insertedCount}개 등록 완료 (중복 건너뜀 ${skippedDuplicates}개${samplebookRegistered ? ', 샘플북 자동 등록 완료' : ''})`,
        });
      } catch (approveErr) {
        await supabaseAdmin
          .from('catalog_ingest_jobs')
          .update({
            status: 'failed',
            error_message: approveErr.message || '승인 등록 중 오류 발생',
            updated_at: new Date().toISOString(),
          })
          .eq('id', jobId);
        return res.status(500).json({
          success: false,
          error: approveErr.message || '승인 등록에 실패했습니다. 재시도 버튼으로 다시 시도할 수 있습니다.',
        });
      }
    }

    return res.status(400).json({ success: false, error: '지원하지 않는 요청입니다.' });
  } catch (err) {
    console.error('[api/catalog-ingest] error:', err?.message || 'Unknown error');
    return res.status(500).json({ success: false, error: '카탈로그 자동등록 서버 오류가 발생했습니다.' });
  }
}
