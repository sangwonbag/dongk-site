// src/services/businessVerificationService.js
import { supabase } from '../lib/supabaseClient';
import { getCurrentUser } from '../lib/auth';

export async function buildAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const user = getCurrentUser();
  if (user?.id) headers['X-User-Id'] = String(user.id);
  if (user?.username) headers['X-Username'] = String(user.username);
  if (user?.role === 'admin' || user?.role === 'staff') {
    if (user?.id) headers['X-Admin-User-Id'] = String(user.id);
    if (user?.username) headers['X-Admin-Username'] = String(user.username);
  }

  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // ignore
    }
  }
  return headers;
}

export async function fetchMyBusinessProfile() {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/business-verification', {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || '사업자 정보를 불러오지 못했습니다.');
  }
  return data.profile;
}

export async function uploadBusinessLicenseFile(file) {
  if (!file) return null;
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('사업자등록증 파일은 JPG, PNG, PDF 형식만 첨부할 수 있습니다.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('파일 크기는 최대 10MB까지 첨부할 수 있습니다.');
  }

  const headers = await buildAuthHeaders();
  const urlRes = await fetch('/api/business-verification', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'upload-url',
      fileName: file.name,
      contentType: file.type,
      fileSize: file.size,
    }),
  });
  const urlData = await urlRes.json().catch(() => ({}));
  if (!urlRes.ok || !urlData.success || !urlData.signedUrl) {
    throw new Error(urlData.error || '파일 업로드 준비에 실패했습니다.');
  }

  const putRes = await fetch(urlData.signedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type,
    },
    body: file,
  });
  if (!putRes.ok) {
    throw new Error('사업자등록증 파일 업로드에 실패했습니다.');
  }

  return {
    path: urlData.path,
    fileName: file.name,
  };
}

export async function submitBusinessVerification(payload) {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/business-verification', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'submit',
      ...payload,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    const err = new Error(data.error || '사업자 인증 요청에 실패했습니다.');
    err.status = data.status || null;
    err.profile = data.profile || null;
    err.code = data.code || null;
    throw err;
  }
  return data;
}

export async function getBusinessLicenseSignedUrl(userId) {
  const headers = await buildAuthHeaders();
  const qs = new URLSearchParams({ action: 'signed-url' });
  if (userId) qs.set('userId', userId);
  const res = await fetch(`/api/business-verification?${qs.toString()}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.signedUrl) {
    throw new Error(data.error || '사업자등록증 파일을 열 수 없습니다.');
  }
  return data;
}

export async function fetchAdminBusinessMembers({ status = 'all', q = '' } = {}) {
  const headers = await buildAuthHeaders();
  const qs = new URLSearchParams({ scope: 'admin', status });
  if (q && q.trim()) qs.set('q', q.trim());
  const res = await fetch(`/api/business-verification?${qs.toString()}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || '사업자 회원 목록을 불러오지 못했습니다.');
  }
  return data.members || [];
}

export async function fetchAdminBusinessLogs(userId = '') {
  const headers = await buildAuthHeaders();
  const qs = new URLSearchParams({ scope: 'admin', action: 'logs' });
  if (userId) qs.set('userId', userId);
  const res = await fetch(`/api/business-verification?${qs.toString()}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || '변경 이력을 불러오지 못했습니다.');
  }
  return data.logs || [];
}

export async function reviewBusinessMember({ userId, decision, reason = '' }) {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/business-verification', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'admin-review',
      userId,
      decision,
      reason,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || '심사 처리에 실패했습니다.');
  }
  return data;
}
