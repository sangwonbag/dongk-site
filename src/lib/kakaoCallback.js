// Snapshot only the expected callback before the SDK consumes its URL fragment.
// This proof belongs to one page load. A previously saved session alone is insufficient.
export function isKakaoCallbackUrl(url) {
  return /^\/(login-callback|auth\/callback)\/*$/i.test(url.pathname);
}

const tokenFields = [
  'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token',
  'token_type', 'expires_in', 'expires_at'
];
const nonblank = value => Boolean(value) && value === value.trim();
const positiveSeconds = value => /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;

export function readKakaoCallback(url) {
  if (!isKakaoCallbackUrl(url)) return null;
  const query = url.searchParams;
  const hash = new URLSearchParams(url.hash.slice(1));
  // Recovery/signup links and query/fragment mixtures are not OAuth callbacks.
  // Reject them before the storefront SDK can persist a different account.
  if (['error', 'error_code', 'error_description', 'type', 'token_hash']
    .some(k => query.has(k) || hash.has(k))) return null;
  if (tokenFields.some(k => query.has(k)) || hash.has('code')) return null;
  const codes = query.getAll('code');
  if (codes.length) {
    return codes.length === 1 && nonblank(codes[0]) && !hash.size ? { code: codes[0] } : null;
  }
  if (tokenFields.some(k => hash.getAll(k).length > 1 || (hash.has(k) && !nonblank(hash.get(k))))) return null;
  const access = hash.get('access_token');
  if (!nonblank(access) || !nonblank(hash.get('refresh_token')) ||
      hash.get('token_type') !== 'bearer' || !positiveSeconds(hash.get('expires_in'))) return null;
  if (hash.has('expires_at') && (!positiveSeconds(hash.get('expires_at')) ||
      Number(hash.get('expires_at')) * 1000 <= Date.now())) return null;
  return { access };
}

const failed = () => new Error('카카오 로그인 정보를 확인할 수 없습니다. 다시 로그인해 주세요.');

export async function resolveKakaoSession(auth, callback) {
  if (!callback) throw failed();
  if (callback.code) {
    // Storefront is configured for implicit flow. A code must be exchanged explicitly.
    const result = await auth.exchangeCodeForSession(callback.code);
    if (result.error || !result.data?.session?.user?.id) throw failed();
    return result.data.session;
  }
  const initialized = await auth.initialize();
  if (initialized.error) throw failed();
  const { data, error } = await auth.getSession();
  if (error || !callback.access || data?.session?.access_token !== callback.access || !data.session.user?.id) {
    throw failed();
  }
  return data.session;
}
