// api/business-verification.js
// 사업자등록증 정보 저장, 국세청 진위확인 API 연동, Private Storage Signed URL, 관리자 승인/반려 API
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const BUCKET_NAME = 'business-licenses';
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'pdf']);
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']);

const BUSINESS_FIELDS = [
  'id',
  'username',
  'name',
  'phone',
  'company_name',
  'user_type',
  'role',
  'business_type',
  'business_number',
  'business_name',
  'representative_name',
  'opening_date',
  'corporate_registration_number',
  'business_address',
  'business_address_detail',
  'head_office_address',
  'head_office_address_detail',
  'business_category',
  'business_item',
  'business_license_path',
  'business_license_filename',
  'business_verification_status',
  'business_verified_at',
  'business_registered_at',
  'business_updated_at',
  'business_privacy_agreed_at',
  'business_rejection_reason',
  'business_nts_status',
  'created_at',
].join(', ');

function getSupabaseAdmin() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('서버의 Supabase 서비스 키 설정이 누락되었습니다.');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getHeader(req, name) {
  const lower = name.toLowerCase();
  return req.headers?.[lower] || req.headers?.[name] || '';
}

function extractDigits(v = '') {
  return String(v || '').replace(/\D/g, '');
}

function formatBizNo(v = '') {
  const d = extractDigits(v).slice(0, 10);
  if (d.length !== 10) return d;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

function formatCorpNo(v = '') {
  const d = extractDigits(v).slice(0, 13);
  if (d.length !== 13) return d;
  return `${d.slice(0, 6)}-${d.slice(6)}`;
}

function validateBusinessNumberChecksum(v = '') {
  const digits = extractDigits(v);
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

function normalizeOpeningDateYmd(v = '') {
  const digits = extractDigits(v);
  if (digits.length !== 8) return null;
  const y = Number(digits.slice(0, 4));
  const m = Number(digits.slice(4, 6));
  const d = Number(digits.slice(6, 8));
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return {
    ymd: `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`,
    compact: digits,
  };
}

async function resolveAuthenticatedUser(req, supabaseAdmin) {
  // 1. Supabase Auth Bearer JWT 우선 확인
  const authHeader = String(getHeader(req, 'authorization') || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const { data: userData, error: authErr } = await supabaseAdmin.auth.getUser(token);
      if (!authErr && userData?.user?.id) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select(BUSINESS_FIELDS)
          .eq('id', userData.user.id)
          .maybeSingle();
        if (profile) {
          return { ok: true, user: profile };
        }
      }
    }
  }

  // 2. 기존 자체 로그인 세션(profiles 테이블 id + username 일치 확인)
  const userId = String(getHeader(req, 'x-user-id') || getHeader(req, 'x-admin-user-id') || '').trim();
  const username = String(getHeader(req, 'x-username') || getHeader(req, 'x-admin-username') || '').trim();

  if (!userId || !username) {
    return { ok: false, status: 401, error: '로그인이 필요한 요청입니다.' };
  }

  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('profiles')
    .select(BUSINESS_FIELDS)
    .eq('id', userId)
    .eq('username', username)
    .maybeSingle();

  if (profileErr || !profile) {
    return { ok: false, status: 401, error: '유효하지 않은 회원 인증 정보입니다.' };
  }

  return { ok: true, user: profile };
}

function isAdminProfile(profile) {
  return Boolean(profile && (profile.role === 'admin' || profile.role === 'staff'));
}

async function verifyWithNtsApi({ bNo, startDt, pNm, bNm, corpNo }) {
  const apiKey = (
    process.env.NTS_API_KEY ||
    process.env.NTS_BUSINESS_API_KEY ||
    process.env.DATA_GO_KR_API_KEY ||
    ''
  ).trim();

  // 국세청 API 키 미설정 시: 절대 인증 성공 처리하지 않고 관리자 확인 대기 상태로 전환
  if (!apiKey) {
    return {
      outcome: 'pending_no_key',
      ntsStatus: 'API_KEY_UNCONFIGURED',
      message: '사업자 정보가 정상 접수되었습니다. 현재 관리자 확인 대기 상태이며, 승인 완료 후 구매가 가능합니다.',
    };
  }

  const serviceKeyParam = apiKey.includes('%') ? apiKey : encodeURIComponent(apiKey);
  const endpoint = `https://api.odcloud.kr/api/nts-businessman/v1/validate?serviceKey=${serviceKeyParam}`;

  const payload = {
    businesses: [
      {
        b_no: bNo,
        start_dt: startDt,
        p_nm: pNm,
        p_nm2: '',
        b_nm: bNm || '',
        corp_no: corpNo || '',
        b_sector: '',
        b_type: '',
        b_adr: '',
      },
    ],
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      return {
        outcome: 'server_error',
        ntsStatus: `HTTP_${response.status}`,
        message: '인증 서버 연결에 실패했습니다. 다시 시도해 주세요.',
      };
    }

    const json = await response.json();
    const item = Array.isArray(json?.data) ? json.data[0] : null;
    if (!item) {
      return {
        outcome: 'server_error',
        ntsStatus: 'EMPTY_RESPONSE',
        message: '인증 서버 연결에 실패했습니다. 다시 시도해 주세요.',
      };
    }

    // valid === '01': 진위확인 일치 / '02': 불일치
    if (item.valid !== '01') {
      return {
        outcome: 'mismatch',
        ntsStatus: `VALID_${item.valid || 'UNKNOWN'}`,
        message: '사업자 정보가 일치하지 않습니다.',
      };
    }

    // status.b_stt_cd === '01': 계속사업자 (02: 휴업자, 03: 폐업자)
    const statusCode = item.status?.b_stt_cd || '';
    if (statusCode !== '01') {
      return {
        outcome: 'invalid_status',
        ntsStatus: `STT_${statusCode || 'UNKNOWN'}`,
        message: '사업자 상태를 확인해 주세요.',
      };
    }

    return {
      outcome: 'verified',
      ntsStatus: 'VALID_01_ACTIVE_01',
      message: '사업자 인증이 완료되었습니다.',
    };
  } catch {
    // 개인정보/사업자번호는 로그에 남기지 않음
    return {
      outcome: 'server_error',
      ntsStatus: 'NETWORK_ERROR',
      message: '인증 서버 연결에 실패했습니다. 다시 시도해 주세요.',
    };
  }
}

async function writeAuditLog(supabaseAdmin, entry) {
  try {
    await supabaseAdmin.from('business_verification_logs').insert({
      user_id: entry.userId,
      action: entry.action,
      previous_status: entry.previousStatus || null,
      new_status: entry.newStatus,
      actor_id: entry.actorId || null,
      actor_role: entry.actorRole || 'user',
      actor_name: entry.actorName || null,
      reason: entry.reason || null,
    });
  } catch {
    // 감사 로그 테이블 미생성 환경에서도 본 흐름이 중단되지 않도록 방어
  }
}

function sanitizeExtension(fileName = '', contentType = '') {
  const ext = String(fileName).split('.').pop()?.toLowerCase()?.replace(/[^a-z0-9]/g, '') || '';
  if (ALLOWED_EXTENSIONS.has(ext)) return ext;
  const map = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'application/pdf': 'pdf',
  };
  return map[String(contentType).toLowerCase()] || '';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-User-Id, X-Username, X-Admin-User-Id, X-Admin-Username'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const authResult = await resolveAuthenticatedUser(req, supabaseAdmin);
    if (!authResult.ok) {
      return res.status(authResult.status).json({
        success: false,
        error: authResult.error,
      });
    }

    const currentUser = authResult.user;
    const isAdmin = isAdminProfile(currentUser);

    // ================= GET =================
    if (req.method === 'GET') {
      const scope = String(req.query?.scope || 'me');
      const action = String(req.query?.action || '');

      // Private Storage Signed URL 발급 (본인 또는 관리자만, 유효기간 5분)
      if (action === 'signed-url') {
        const targetUserId = String(req.query?.userId || currentUser.id).trim();
        if (!isAdmin && targetUserId !== currentUser.id) {
          return res.status(403).json({ success: false, error: '접근 권한이 없습니다.' });
        }

        const { data: targetProfile, error: tErr } = await supabaseAdmin
          .from('profiles')
          .select('id, business_license_path, business_license_filename')
          .eq('id', targetUserId)
          .maybeSingle();

        if (tErr || !targetProfile?.business_license_path) {
          return res.status(404).json({ success: false, error: '등록된 사업자등록증 파일이 없습니다.' });
        }

        const { data: signedData, error: signErr } = await supabaseAdmin.storage
          .from(BUCKET_NAME)
          .createSignedUrl(targetProfile.business_license_path, 300);

        if (signErr || !signedData?.signedUrl) {
          return res.status(500).json({ success: false, error: '파일 열람 URL 생성에 실패했습니다.' });
        }

        return res.status(200).json({
          success: true,
          signedUrl: signedData.signedUrl,
          fileName: targetProfile.business_license_filename || 'business-license',
          expiresIn: 300,
        });
      }

      // 관리자: 사업자 회원 목록 및 이력 조회
      if (scope === 'admin') {
        if (!isAdmin) {
          return res.status(403).json({ success: false, error: '관리자 권한이 필요합니다.' });
        }

        if (action === 'logs') {
          const targetUserId = String(req.query?.userId || '').trim();
          let logQuery = supabaseAdmin
            .from('business_verification_logs')
            .select('id, user_id, action, previous_status, new_status, actor_id, actor_role, actor_name, reason, created_at')
            .order('created_at', { ascending: false })
            .limit(100);

          if (targetUserId) {
            logQuery = logQuery.eq('user_id', targetUserId);
          }

          const { data: logs, error: logErr } = await logQuery;
          if (logErr) {
            return res.status(200).json({ success: true, logs: [] });
          }
          return res.status(200).json({ success: true, logs: logs || [] });
        }

        const statusFilter = String(req.query?.status || 'all').trim();
        const search = String(req.query?.q || '').trim();

        let query = supabaseAdmin
          .from('profiles')
          .select(BUSINESS_FIELDS)
          .order('business_updated_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false })
          .limit(300);

        if (statusFilter && statusFilter !== 'all') {
          query = query.eq('business_verification_status', statusFilter);
        }

        const { data: rows, error: listErr } = await query;
        if (listErr) {
          return res.status(500).json({ success: false, error: '사업자 회원 목록 조회에 실패했습니다.' });
        }

        let filtered = rows || [];
        if (search) {
          const normQ = search.toLowerCase();
          const digitsQ = extractDigits(search);
          filtered = filtered.filter((r) => {
            const nameMatch =
              String(r.business_name || '').toLowerCase().includes(normQ) ||
              String(r.company_name || '').toLowerCase().includes(normQ) ||
              String(r.representative_name || '').toLowerCase().includes(normQ) ||
              String(r.name || '').toLowerCase().includes(normQ) ||
              String(r.username || '').toLowerCase().includes(normQ);
            const numMatch = digitsQ
              ? extractDigits(r.business_number || '').includes(digitsQ)
              : false;
            return nameMatch || numMatch;
          });
        }

        return res.status(200).json({
          success: true,
          members: filtered,
        });
      }

      // 일반 회원: 본인 사업자 정보 조회
      return res.status(200).json({
        success: true,
        profile: currentUser,
      });
    }

    // ================= POST =================
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const action = String(body.action || 'submit');

      // Action 1: Private Storage 업로드용 Signed Upload URL 발급
      if (action === 'upload-url') {
        const fileName = String(body.fileName || '').trim();
        const contentType = String(body.contentType || '').toLowerCase().trim();
        const fileSize = Number(body.fileSize || 0);

        if (!ALLOWED_MIMES.has(contentType)) {
          return res.status(400).json({
            success: false,
            error: '사업자등록증 파일은 JPG, PNG, PDF 형식만 첨부할 수 있습니다.',
          });
        }
        if (fileSize <= 0 || fileSize > MAX_FILE_SIZE_BYTES) {
          return res.status(400).json({
            success: false,
            error: '파일 크기는 최대 10MB까지 첨부할 수 있습니다.',
          });
        }

        const ext = sanitizeExtension(fileName, contentType);
        if (!ext) {
          return res.status(400).json({
            success: false,
            error: '지원하지 않는 파일 확장자입니다. (JPG, PNG, PDF)',
          });
        }

        const safePath = `${currentUser.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { data: uploadData, error: uploadErr } = await supabaseAdmin.storage
          .from(BUCKET_NAME)
          .createSignedUploadUrl(safePath);

        if (uploadErr || !uploadData?.signedUrl) {
          return res.status(500).json({
            success: false,
            error: '사업자등록증 업로드 URL 생성에 실패했습니다.',
          });
        }

        return res.status(200).json({
          success: true,
          path: safePath,
          token: uploadData.token,
          signedUrl: uploadData.signedUrl,
        });
      }

      // Action 2: 관리자 승인 / 반려 처리
      if (action === 'admin-review') {
        if (!isAdmin) {
          return res.status(403).json({ success: false, error: '관리자 권한이 필요합니다.' });
        }

        const targetUserId = String(body.userId || '').trim();
        const decision = String(body.decision || '').trim(); // 'approve' | 'reject'
        const reason = String(body.reason || '').trim();

        if (!targetUserId || !['approve', 'reject'].includes(decision)) {
          return res.status(400).json({ success: false, error: '잘못된 심사 요청입니다.' });
        }
        if (decision === 'reject' && !reason) {
          return res.status(400).json({ success: false, error: '반려 사유를 입력해 주세요.' });
        }

        const { data: target, error: tErr } = await supabaseAdmin
          .from('profiles')
          .select(BUSINESS_FIELDS)
          .eq('id', targetUserId)
          .maybeSingle();

        if (tErr || !target) {
          return res.status(404).json({ success: false, error: '대상 회원을 찾을 수 없습니다.' });
        }

        const nowIso = new Date().toISOString();
        const nextStatus = decision === 'approve' ? 'verified' : 'rejected';

        const updatePayload = {
          business_verification_status: nextStatus,
          business_verified_at: decision === 'approve' ? nowIso : null,
          business_rejection_reason: decision === 'reject' ? reason : null,
          business_updated_at: nowIso,
        };

        const { data: updated, error: updErr } = await supabaseAdmin
          .from('profiles')
          .update(updatePayload)
          .eq('id', targetUserId)
          .select(BUSINESS_FIELDS)
          .single();

        if (updErr) {
          return res.status(500).json({ success: false, error: '심사 상태 반영에 실패했습니다.' });
        }

        await writeAuditLog(supabaseAdmin, {
          userId: targetUserId,
          action: decision === 'approve' ? 'admin_approved' : 'admin_rejected',
          previousStatus: target.business_verification_status,
          newStatus: nextStatus,
          actorId: currentUser.id,
          actorRole: currentUser.role || 'admin',
          actorName: currentUser.name || currentUser.username,
          reason: decision === 'reject' ? reason : '관리자 승인',
        });

        return res.status(200).json({
          success: true,
          profile: updated,
          message: decision === 'approve' ? '사업자 인증을 승인했습니다.' : '사업자 인증을 반려했습니다.',
        });
      }

      // Action 3: 회원 사업자 정보 등록/수정 및 국세청 진위확인
      if (action === 'submit') {
        const businessType = String(body.business_type || '').trim(); // 'individual' | 'corporate'
        const rawBizNo = extractDigits(body.business_number || '');
        const businessName = String(body.business_name || '').trim();
        const representativeName = String(body.representative_name || '').trim();
        const parsedDate = normalizeOpeningDateYmd(body.opening_date || '');
        const rawCorpNo = extractDigits(body.corporate_registration_number || '');
        const businessAddress = String(body.business_address || '').trim();
        const businessAddressDetail = String(body.business_address_detail || '').trim();
        const headOfficeAddress =
          businessType === 'corporate' ? String(body.head_office_address || '').trim() : null;
        const headOfficeAddressDetail =
          businessType === 'corporate' ? String(body.head_office_address_detail || '').trim() : null;
        const businessCategory = Array.isArray(body.business_category)
          ? body.business_category.map((v) => String(v || '').trim()).filter(Boolean).join(', ')
          : String(body.business_category || '').trim();
        const businessItem = Array.isArray(body.business_item)
          ? body.business_item.map((v) => String(v || '').trim()).filter(Boolean).join(', ')
          : String(body.business_item || '').trim();
        const privacyAgreed = Boolean(body.privacy_agreed);
        const licensePath = body.business_license_path
          ? String(body.business_license_path).trim()
          : currentUser.business_license_path || null;
        const licenseFileName = body.business_license_filename
          ? String(body.business_license_filename).trim()
          : currentUser.business_license_filename || null;

        // 1 & 2. 사업자등록번호 10자리 및 체크섬 검증
        if (rawBizNo.length !== 10 || !validateBusinessNumberChecksum(rawBizNo)) {
          return res.status(400).json({
            success: false,
            code: 'INVALID_BUSINESS_NUMBER',
            error: '잘못된 사업자등록번호입니다.',
          });
        }

        // 3. 필수 입력 항목 누락 확인
        if (
          !['individual', 'corporate'].includes(businessType) ||
          !businessName ||
          !representativeName ||
          !parsedDate ||
          !businessAddress ||
          !businessCategory ||
          !businessItem ||
          !privacyAgreed
        ) {
          return res.status(400).json({
            success: false,
            code: 'MISSING_REQUIRED_FIELDS',
            error: '사업자등록증 정보를 다시 확인해 주세요.',
          });
        }

        if (businessType === 'corporate') {
          if (rawCorpNo.length !== 13 || !headOfficeAddress) {
            return res.status(400).json({
              success: false,
              code: 'MISSING_CORPORATE_FIELDS',
              error: '사업자등록증 정보를 다시 확인해 주세요.',
            });
          }
        }

        // 파일 경로 소유권 확인 (다른 회원 경로 주입 차단)
        if (licensePath && !licensePath.startsWith(`${currentUser.id}/`)) {
          return res.status(403).json({
            success: false,
            error: '유효하지 않은 파일 경로입니다.',
          });
        }

        const formattedBizNo = formatBizNo(rawBizNo);
        const formattedCorpNo = businessType === 'corporate' ? formatCorpNo(rawCorpNo) : null;
        const prevStatus = currentUser.business_verification_status || 'unregistered';

        // 핵심 인증 정보 변경 여부 확인 (사업자등록번호, 대표자명, 개업연월일)
        const coreInfoChanged =
          extractDigits(currentUser.business_number || '') !== rawBizNo ||
          String(currentUser.representative_name || '').trim() !== representativeName ||
          String(currentUser.opening_date || '').trim() !== parsedDate.ymd;

        // 이미 인증 완료 상태에서 핵심 정보 외(주소, 업태, 종목, 첨부파일 등)만 수정한 경우 기존 인증 유지
        let nextStatus = prevStatus;
        let verifiedAt = currentUser.business_verified_at || null;
        let rejectionReason = null;
        let ntsStatus = currentUser.business_nts_status || null;
        let responseMessage = '사업자 정보가 저장되었습니다.';
        let auditAction = 'submitted';

        const shouldRunVerification = prevStatus !== 'verified' || coreInfoChanged;

        if (shouldRunVerification) {
          if (prevStatus === 'verified' && coreInfoChanged) {
            auditAction = 'info_changed_reset';
          }

          // 4, 5, 6, 7. 국세청 사업자등록정보 진위확인 API 호출
          const ntsResult = await verifyWithNtsApi({
            bNo: rawBizNo,
            startDt: parsedDate.compact,
            pNm: representativeName,
            bNm: businessName,
            corpNo: businessType === 'corporate' ? rawCorpNo : '',
          });

          ntsStatus = ntsResult.ntsStatus;
          responseMessage = ntsResult.message;

          if (ntsResult.outcome === 'verified') {
            nextStatus = 'verified';
            verifiedAt = new Date().toISOString();
            rejectionReason = null;
            auditAction = 'nts_verified';
          } else if (ntsResult.outcome === 'pending_no_key') {
            nextStatus = 'pending';
            verifiedAt = null;
            rejectionReason = null;
            auditAction = 'pending_manual';
          } else if (ntsResult.outcome === 'server_error') {
            // 서버 연결 실패 시 인증 완료 처리 금지
            return res.status(502).json({
              success: false,
              code: 'NTS_SERVER_ERROR',
              error: '인증 서버 연결에 실패했습니다. 다시 시도해 주세요.',
            });
          } else {
            // mismatch or invalid_status -> 인증 실패 기록 및 저장
            nextStatus = 'rejected';
            verifiedAt = null;
            rejectionReason = ntsResult.message;
            auditAction = 'nts_failed';
          }
        }

        const nowIso = new Date().toISOString();
        const updatePayload = {
          business_type: businessType,
          business_number: formattedBizNo,
          business_name: businessName,
          company_name: businessName,
          representative_name: representativeName,
          opening_date: parsedDate.ymd,
          corporate_registration_number: formattedCorpNo,
          business_address: businessAddress,
          business_address_detail: businessAddressDetail || null,
          head_office_address: headOfficeAddress,
          head_office_address_detail: headOfficeAddressDetail || null,
          business_category: businessCategory,
          business_item: businessItem,
          business_license_path: licensePath,
          business_license_filename: licenseFileName,
          business_verification_status: nextStatus,
          business_verified_at: verifiedAt,
          business_registered_at: currentUser.business_registered_at || nowIso,
          business_updated_at: nowIso,
          business_privacy_agreed_at: nowIso,
          business_rejection_reason: rejectionReason,
          business_nts_status: ntsStatus,
        };

        const { data: updatedProfile, error: saveErr } = await supabaseAdmin
          .from('profiles')
          .update(updatePayload)
          .eq('id', currentUser.id)
          .select(BUSINESS_FIELDS)
          .single();

        if (saveErr) {
          return res.status(500).json({
            success: false,
            error: '사업자 정보 저장 중 오류가 발생했습니다. DB 마이그레이션 적용 여부를 확인해 주세요.',
          });
        }

        await writeAuditLog(supabaseAdmin, {
          userId: currentUser.id,
          action: auditAction,
          previousStatus: prevStatus,
          newStatus: nextStatus,
          actorId: currentUser.id,
          actorRole: currentUser.role || 'user',
          actorName: currentUser.name || currentUser.username,
          reason: rejectionReason || responseMessage,
        });

        if (nextStatus === 'rejected') {
          return res.status(400).json({
            success: false,
            status: nextStatus,
            profile: updatedProfile,
            error: rejectionReason || '사업자 정보가 일치하지 않습니다.',
          });
        }

        return res.status(200).json({
          success: true,
          status: nextStatus,
          profile: updatedProfile,
          message: responseMessage,
        });
      }

      return res.status(400).json({ success: false, error: '지원하지 않는 요청입니다.' });
    }

    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  } catch (err) {
    console.error('[api/business-verification] error:', err?.message || 'Unknown error');
    return res.status(500).json({
      success: false,
      error: '인증 서버 연결에 실패했습니다. 다시 시도해 주세요.',
    });
  }
}
