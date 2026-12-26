import { createClient } from '@supabase/supabase-js';

// Use the same project as the protected write. Never run the membership check as a service role.
export async function verifyCatalogOperator(req, url) {
  const header = req.headers?.authorization;
  const token = typeof header === 'string' ? header.match(/^Bearer ([^\s,]+)$/i)?.[1] : null;
  const unauthorized = { ok: false, status: 401, error: '관리자 계정으로 다시 로그인해 주세요.' };
  const unavailable = { ok: false, status: 503, error: '관리자 권한을 확인할 수 없습니다.' };
  if (!token) return unauthorized;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return unavailable;

  try {
    const caller = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await caller.auth.getUser(token);
    if (error || !data?.user?.id || data.user.is_anonymous) return unauthorized;
    const access = await caller.rpc('dk_has_inquiry_access');
    if (access.error) return unavailable;
    if (access.data !== true) {
      return { ok: false, status: 403, error: '등록된 관리자만 이용할 수 있습니다.' };
    }
    return { ok: true, client: caller };
  } catch {
    return unavailable;
  }
}
