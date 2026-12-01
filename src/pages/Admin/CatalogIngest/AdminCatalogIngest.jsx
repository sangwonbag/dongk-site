// src/pages/Admin/CatalogIngest/AdminCatalogIngest.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import * as tus from 'tus-js-client';
import MainLayout from '../../../components/layout/MainLayout';
import { supabase } from '../../../lib/supabaseClient';
import { getCurrentUser } from '../../../lib/auth';
import { analyzeCatalogZip, getExtension } from '../../../utils/catalogZipParser';
import { materials as localMaterials } from '../../../data/materials.db';
import {
  ArrowLeft,
  UploadCloud,
  FileArchive,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Eye,
  Play,
  Pause,
  RotateCcw,
  BookOpen,
} from 'lucide-react';
import './AdminCatalogIngest.css';

const MAX_BYTES = 500 * 1024 * 1024; // 500MB
const TUS_CHUNK_SIZE = 6 * 1024 * 1024; // Supabase TUS 권장 6MB 청크

async function computeFileSha256(file) {
  const buf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function buildAdminHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const user = getCurrentUser();
  if (user?.id) {
    headers['X-Admin-User-Id'] = String(user.id);
    headers['X-User-Id'] = String(user.id);
  }
  if (user?.username) {
    headers['X-Admin-Username'] = String(user.username);
    headers['X-Username'] = String(user.username);
  }
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    } catch {
      // ignore
    }
  }
  return headers;
}

function buildExistingKeySet() {
  const keys = new Set();
  for (const m of localMaterials || []) {
    if (m.id) keys.add(String(m.id).toLowerCase());
    if (m.code) {
      const c = String(m.code).replace(/\s+/g, '').toUpperCase();
      keys.add(c);
      if (m.brand) keys.add(`${String(m.brand).trim().toLowerCase()}::${c}`);
    }
  }
  return keys;
}

const STATUS_LABELS = {
  uploaded: { label: '업로드 완료', tone: 'neutral' },
  analyzing: { label: '분석 중', tone: 'info' },
  preview_ready: { label: '승인 대기', tone: 'warning' },
  approving: { label: '등록 진행 중', tone: 'info' },
  completed: { label: '등록 완료', tone: 'success' },
  failed: { label: '실패 (재시도 가능)', tone: 'danger' },
};

export default function AdminCatalogIngest() {
  const navigate = useNavigate();
  const tusUploadRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [fileHash, setFileHash] = useState('');
  const [localPreview, setLocalPreview] = useState(null);
  const [activeJob, setActiveJob] = useState(null);

  const [phase, setPhase] = useState('idle'); // idle | hashing | uploading | paused | analyzing | preview | approving | done
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [previewSearch, setPreviewSearch] = useState('');

  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const loadJobs = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const headers = await buildAdminHeaders();
      const res = await fetch('/api/catalog-ingest', { method: 'GET', headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setJobs(data.jobs || []);
      }
    } catch {
      // ignore offline/local dev API absence
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  // 1. 파일 선택 시 즉시 형식/크기 검증 + SHA-256 계산 + 클라이언트 ZIP 사전 미리보기
  const handleFileChange = async (file) => {
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    setActiveJob(null);
    setLocalPreview(null);
    setUploadProgress(0);

    const ext = getExtension(file.name);
    if (!['zip', 'pdf'].includes(ext)) {
      setErrorMsg('PDF 또는 ZIP 파일만 업로드할 수 있습니다.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      setErrorMsg('파일 크기는 최대 500MB까지 지원합니다.');
      return;
    }

    setSelectedFile(file);
    setPhase('hashing');
    try {
      const sha = await computeFileSha256(file);
      setFileHash(sha);

      if (ext === 'zip') {
        const existingKeys = buildExistingKeySet();
        const parsed = await analyzeCatalogZip(file, existingKeys);
        setLocalPreview(parsed);
      } else {
        const baseTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        setLocalPreview({
          source_name: file.name,
          category: '데코타일',
          brand: '미분류 (PDF)',
          series: baseTitle,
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
            pdf_entry: file.name,
            cover_entry: null,
            title: baseTitle,
          },
          products: [],
        });
      }
      setPhase('preview');
    } catch (err) {
      setErrorMsg(err.message || '파일 분석 중 오류가 발생했습니다.');
      setPhase('idle');
    }
  };

  // 2. Supabase dk-catalog-inbox 비공개 버킷 TUS 재개 가능 업로드 실행
  const handleStartTusUpload = async () => {
    if (!selectedFile) return;
    setErrorMsg('');
    setSuccessMsg('');
    setPhase('uploading');
    setUploadProgress(0);

    try {
      const headers = await buildAdminHeaders();
      const sessionRes = await fetch('/api/catalog-ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'create-tus-session',
          fileName: selectedFile.name,
          fileSize: selectedFile.size,
          fileSha256: fileHash,
        }),
      });
      const sessionData = await sessionRes.json().catch(() => ({}));
      if (!sessionRes.ok || !sessionData.success) {
        throw new Error(sessionData.error || 'TUS 업로드 세션 생성에 실패했습니다.');
      }

      const { job, tus: tusCfg } = sessionData;
      setActiveJob(job);

      // Supabase 세션 토큰 또는 anon key 기반 TUS 인증 헤더 구성
      let bearerToken = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) {
          bearerToken = data.session.access_token;
        }
      }

      await new Promise((resolve, reject) => {
        const upload = new tus.Upload(selectedFile, {
          endpoint: tusCfg.endpoint,
          retryDelays: [0, 2000, 5000, 10000],
          chunkSize: TUS_CHUNK_SIZE,
          headers: {
            authorization: `Bearer ${bearerToken}`,
            'x-upsert': 'true',
          },
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          metadata: {
            bucketName: tusCfg.bucketName,
            objectName: tusCfg.objectName,
            contentType: selectedFile.type || (selectedFile.name.endsWith('.pdf') ? 'application/pdf' : 'application/zip'),
            cacheControl: '3600',
          },
          onError: (err) => reject(err),
          onProgress: (bytesUploaded, bytesTotal) => {
            const pct = bytesTotal > 0 ? Math.round((bytesUploaded / bytesTotal) * 100) : 0;
            setUploadProgress(pct);
          },
          onSuccess: () => resolve(),
        });

        tusUploadRef.current = upload;
        upload.findPreviousUploads().then((prev) => {
          if (prev.length > 0) upload.resumeFromPreviousUpload(prev[0]);
          upload.start();
        });
      });

      // 업로드 완료 -> 서버 측 ZIP/PDF 검증 및 최종 미리보기 생성
      setPhase('analyzing');
      const analyzeRes = await fetch('/api/catalog-ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'analyze',
          jobId: job.id,
          category: localPreview?.category,
          brand: localPreview?.brand,
          series: localPreview?.series,
        }),
      });
      const analyzeData = await analyzeRes.json().catch(() => ({}));
      if (!analyzeRes.ok || !analyzeData.success) {
        throw new Error(analyzeData.error || '서버 측 카탈로그 분석에 실패했습니다.');
      }

      setActiveJob(analyzeData.job);
      if (analyzeData.preview) setLocalPreview(analyzeData.preview);
      setPhase('preview');
      setSuccessMsg('dk-catalog-inbox 비공개 버킷 업로드 및 서버 분석이 완료되었습니다. 아래 미리보기 확인 후 승인해 주세요.');
      loadJobs();
    } catch (err) {
      setErrorMsg(err.message || '업로드 또는 분석 중 오류가 발생했습니다.');
      setPhase('preview');
      loadJobs();
    }
  };

  const handlePauseTus = () => {
    if (tusUploadRef.current) {
      tusUploadRef.current.abort();
      setPhase('paused');
    }
  };

  const handleResumeTus = () => {
    if (tusUploadRef.current) {
      setPhase('uploading');
      tusUploadRef.current.start();
    }
  };

  // 3. 관리자 승인 및 실제 DB/샘플북 반영
  const handleApproveJob = async (jobId) => {
    if (!jobId) return;
    if (!window.confirm('미리보기 내용을 승인하고 신규 상품 및 샘플북을 실제 등록할까요?\n(기존 상품의 가격·재고·LOT·거래내역은 변경되지 않습니다.)')) {
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setPhase('approving');

    try {
      const headers = await buildAdminHeaders();
      const res = await fetch('/api/catalog-ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'approve', jobId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || '승인 등록에 실패했습니다.');
      }
      setActiveJob(data.job);
      setPhase('done');
      setSuccessMsg(data.message || '승인 및 자동등록이 완료되었습니다.');
      loadJobs();
    } catch (err) {
      setErrorMsg(err.message || '승인 등록 중 오류가 발생했습니다.');
      setPhase('preview');
      loadJobs();
    }
  };

  // 4. 실패한 작업 재시도
  const handleRetryJob = async (jobId) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const headers = await buildAdminHeaders();
      const res = await fetch('/api/catalog-ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'retry', jobId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || '재시도에 실패했습니다.');
      }
      setSuccessMsg(data.message || '작업 재시도가 완료되었습니다.');
      loadJobs();
    } catch (err) {
      setErrorMsg(err.message || '재시도 중 오류가 발생했습니다.');
      loadJobs();
    }
  };

  const filteredPreviewProducts = (localPreview?.products || []).filter((p) => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.code || '').toLowerCase().includes(q) ||
      String(p.collection || '').toLowerCase().includes(q) ||
      String(p.family || '').toLowerCase().includes(q) ||
      String(p.name || '').toLowerCase().includes(q)
    );
  });

  return (
    <MainLayout>
      <div className="catalog-ingest-page">
        <div className="ci-header">
          <div className="ci-title-row">
            <button type="button" className="ci-back-btn" onClick={() => navigate('/admin')}>
              <ArrowLeft size={16} /> 대시보드
            </button>
            <h1><UploadCloud size={22} /> 카탈로그 자동등록</h1>
          </div>
          <button type="button" className="ci-refresh-btn" onClick={loadJobs} disabled={loadingJobs}>
            <RefreshCw size={15} /> 작업 이력 새로고침
          </button>
        </div>

        <div className="ci-security-note">
          <ShieldCheck size={17} />
          <span>
            <strong>직접 업로드(TUS) 보안 파이프라인:</strong> PDF/ZIP 파일은 Supabase 비공개 버킷(<code>dk-catalog-inbox</code>)에 6MB 청크 재개 업로드로 전송되며, ZIP 경로 조작 검증 및 관리자 승인 후에만 신규 등록됩니다. 기존 상품의 가격·재고·LOT·거래내역은 변경되지 않습니다.
          </span>
        </div>

        {/* 파일 업로드 드롭존 */}
        <section className="ci-upload-card">
          <label className="ci-dropzone">
            <input
              type="file"
              accept=".zip,.pdf,application/zip,application/pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileChange(f);
              }}
            />
            <div className="ci-dropzone-icon">
              {selectedFile?.name.endsWith('.pdf') ? <FileText size={34} /> : <FileArchive size={34} />}
            </div>
            <strong>{selectedFile ? selectedFile.name : 'PDF 또는 ZIP 카탈로그 파일을 선택하세요'}</strong>
            <span>
              {selectedFile
                ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB · SHA-256: ${fileHash ? fileHash.slice(0, 16) + '...' : '계산 중'}`
                : '예: fineo_ALL.zip (manifest.json + products.csv + 썸네일/상세/주의사항 + 원본 PDF) · 최대 500MB'}
            </span>
          </label>

          {/* TUS 업로드 진행 바 및 일시정지/재개 컨트롤 */}
          {(phase === 'uploading' || phase === 'paused' || phase === 'analyzing') && (
            <div className="ci-progress-wrap">
              <div className="ci-progress-head">
                <span>
                  {phase === 'analyzing'
                    ? '서버에서 ZIP/PDF 구조 및 중복 여부를 분석 중입니다...'
                    : phase === 'paused'
                      ? `TUS 업로드 일시정지됨 (${uploadProgress}%)`
                      : `dk-catalog-inbox TUS 재개 가능 업로드 중... (${uploadProgress}%)`}
                </span>
                <div className="ci-progress-btns">
                  {phase === 'uploading' && (
                    <button type="button" onClick={handlePauseTus}><Pause size={14} /> 일시정지</button>
                  )}
                  {phase === 'paused' && (
                    <button type="button" onClick={handleResumeTus}><Play size={14} /> 이어서 업로드</button>
                  )}
                </div>
              </div>
              <div className="ci-progress-track">
                <div className="ci-progress-fill" style={{ width: `${phase === 'analyzing' ? 100 : uploadProgress}%` }} />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="ci-alert error"><AlertTriangle size={16} /> <span>{errorMsg}</span></div>
          )}
          {successMsg && (
            <div className="ci-alert success"><CheckCircle2 size={16} /> <span>{successMsg}</span></div>
          )}
        </section>

        {/* 미리보기 및 승인 패널 */}
        {localPreview && (
          <section className="ci-preview-card">
            <div className="ci-preview-head">
              <div>
                <h2><Eye size={18} /> 등록 전 미리보기 및 자동 매칭 결과</h2>
                <p>
                  카테고리: <strong>{localPreview.category}</strong> · 브랜드: <strong>{localPreview.brand}</strong> · 제품군: <strong>{localPreview.series || '-'}</strong>
                </p>
              </div>
              <div className="ci-preview-actions">
                {(!activeJob || activeJob.status !== 'preview_ready') && (
                  <button
                    type="button"
                    className="ci-btn-primary"
                    disabled={phase === 'uploading' || phase === 'analyzing'}
                    onClick={handleStartTusUpload}
                  >
                    <UploadCloud size={16} /> dk-catalog-inbox 업로드 및 서버 검증
                  </button>
                )}
                {activeJob?.status === 'preview_ready' && (
                  <button
                    type="button"
                    className="ci-btn-approve"
                    disabled={phase === 'approving'}
                    onClick={() => handleApproveJob(activeJob.id)}
                  >
                    <CheckCircle2 size={16} /> {phase === 'approving' ? '승인 등록 중...' : `승인 및 최종 등록 (${localPreview.new_items_count}개)`}
                  </button>
                )}
              </div>
            </div>

            <div className="ci-preview-stats">
              <div className="ci-stat"><span>전체 분석 상품</span><strong>{localPreview.total_items}개</strong></div>
              <div className="ci-stat ok"><span>신규 등록 대상</span><strong>{localPreview.new_items_count}개</strong></div>
              <div className="ci-stat warn"><span>기존 중복 건너뜀</span><strong>{localPreview.duplicate_items_count}개</strong></div>
              <div className="ci-stat"><span>썸네일 / 상세 매칭</span><strong>{localPreview.matched_thumbnails} / {localPreview.matched_details}</strong></div>
              <div className="ci-stat"><span>공통 설명 / 주의사항</span><strong>{localPreview.common_descriptions.length} / {localPreview.common_cautions.length}</strong></div>
              <div className="ci-stat">
                <span>샘플북 자동등록</span>
                <strong>
                  <BookOpen size={14} /> {localPreview.samplebook?.included ? '포함 (PDF+표지)' : '미포함'}
                </strong>
              </div>
            </div>

            {localPreview.products?.length > 0 && (
              <>
                <div className="ci-preview-filter">
                  <input
                    type="text"
                    placeholder="상품코드, 컬렉션, 패밀리 검색 (예: FSU6101, Pietro Stone)"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                  />
                  <span>표시: {filteredPreviewProducts.length} / {localPreview.products.length}개</span>
                </div>

                <div className="ci-table-wrap">
                  <table className="ci-table">
                    <thead>
                      <tr>
                        <th>상태</th>
                        <th>코드</th>
                        <th>패밀리 / 컬렉션</th>
                        <th>규격 · 두께 · 포장</th>
                        <th>매칭 자산</th>
                        <th>가격 정책</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPreviewProducts.slice(0, 100).map((p) => (
                        <tr key={p.id}>
                          <td>
                            <span className={`ci-badge ${p.is_duplicate ? 'warn' : 'ok'}`}>
                              {p.is_duplicate ? '중복 건너뜀' : '신규 등록'}
                            </span>
                          </td>
                          <td className="font-mono"><strong>{p.code}</strong></td>
                          <td>
                            <strong>{p.collection || '-'}</strong>
                            <div className="ci-sub">{p.family}</div>
                          </td>
                          <td>
                            {p.spec} · {p.thickness}
                            <div className="ci-sub">{p.specs?.packing || '-'}</div>
                          </td>
                          <td className="ci-sub">
                            썸네일 {p.thumbnail_entry ? '✓' : '-'} · 상세 {p.detail_entries?.length || 0} · 설명 {p.description_entries?.length || 0} · 주의 {p.caution_entries?.length || 0}
                          </td>
                          <td>
                            <strong>{p.price_status === 'inquiry' || !p.price ? '가격문의' : `${Number(p.price).toLocaleString()}원`}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        {/* 최근 카탈로그 자동등록 작업 이력 및 실패 재시도 */}
        <section className="ci-jobs-card">
          <h2>최근 카탈로그 자동등록 작업 이력</h2>
          {loadingJobs ? (
            <div className="ci-empty">작업 이력을 불러오는 중...</div>
          ) : jobs.length === 0 ? (
            <div className="ci-empty">아직 등록된 자동등록 작업이 없습니다.</div>
          ) : (
            <div className="ci-table-wrap">
              <table className="ci-table">
                <thead>
                  <tr>
                    <th>상태</th>
                    <th>파일명</th>
                    <th>브랜드 / 제품군</th>
                    <th>신규 / 중복</th>
                    <th>등록 일시</th>
                    <th>작업</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => {
                    const meta = STATUS_LABELS[j.status] || { label: j.status, tone: 'neutral' };
                    return (
                      <tr key={j.id}>
                        <td><span className={`ci-badge ${meta.tone}`}>{meta.label}</span></td>
                        <td>
                          <strong>{j.file_name}</strong>
                          {j.error_message && <div className="ci-err-text">{j.error_message}</div>}
                        </td>
                        <td>{j.brand || '-'} / {j.series || '-'}</td>
                        <td>{j.new_items_count || 0} / {j.duplicate_items_count || 0}</td>
                        <td className="ci-sub">{new Date(j.created_at).toLocaleString('ko-KR')}</td>
                        <td>
                          {j.status === 'preview_ready' && (
                            <button type="button" className="ci-sm-btn approve" onClick={() => handleApproveJob(j.id)}>
                              승인 등록
                            </button>
                          )}
                          {j.status === 'failed' && (
                            <button type="button" className="ci-sm-btn retry" onClick={() => handleRetryJob(j.id)}>
                              <RotateCcw size={13} /> 재시도
                            </button>
                          )}
                          {j.status === 'completed' && <span className="ci-sub">완료</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </MainLayout>
  );
}
