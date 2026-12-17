// Imported before the storefront SDK and BrowserRouter. Never persist a recovery URL.
export const OPERATOR_PASSWORD_PATH = '/operator/password';
const RESET_PATH = '/reset-password';
const customerPaths = new Set([RESET_PATH, '/account/update-password']);
const pathOf = url => url.pathname.replace(/\/+$/, '').toLowerCase() || '/';
const values = (url, key) => [
  ...url.searchParams.getAll(key), ...new URLSearchParams(url.hash.slice(1)).getAll(key)
];

function parsePayload(url) {
  const hash = new URLSearchParams(url.hash.slice(1));
  const query = url.searchParams;
  const invalid = { invalid: true };
  if (['error', 'error_code', 'error_description', 'code'].some(k => hash.has(k) || query.has(k))) return invalid;
  const types = values(url, 'type');
  if (types.length !== 1 || types[0] !== 'recovery') return invalid;
  if (query.has('access_token') || query.has('refresh_token') || hash.has('token_hash')) return invalid;
  const expires = values(url, 'expires_at');
  if (expires.length > 1 || (expires.length && !(Number(expires[0]) * 1000 > Date.now()))) return invalid;
  const tokens = query.getAll('token_hash');
  const access = hash.getAll('access_token');
  const refresh = hash.getAll('refresh_token');
  if (tokens.length === 1 && tokens[0].trim() && !access.length && !refresh.length) {
    return { tokenHash: tokens[0] };
  }
  if (!tokens.length && access.length === 1 && refresh.length === 1 && access[0].trim() && refresh[0].trim()) {
    return { access: access[0], refresh: refresh[0] };
  }
  return invalid;
}

export function parseOperatorLink(url) {
  if (pathOf(url) !== OPERATOR_PASSWORD_PATH) return null;
  return url.search || url.hash ? parsePayload(url) : {};
}

function capture(url) {
  const path = pathOf(url);
  const operator = parseOperatorLink(url);
  if (operator) return { path, operator };
  if (customerPaths.has(path)) return { path, customer: parsePayload(url) };
  // Keep explicit recovery material out of OAuth and the storefront, even on a wrong path.
  const types = values(url, 'type');
  const untypedExpiry = path === '/' && !types.length && values(url, 'error_code').includes('otp_expired');
  const lost = types.includes('recovery') && (path === '/' || path === '/login-callback' || path === '/auth/callback');
  if (lost || untypedExpiry) {
    return { path: RESET_PATH, customer: { invalid: true, ambiguous: true } };
  }
  return null;
}

const entry = typeof window !== 'undefined' && window.location?.href
  ? capture(new URL(window.location.href)) : null;
export const isOperatorPasswordEntry = Boolean(entry?.operator);
export const isRecoveryEntry = Boolean(entry);
if (entry && (window.location.search || window.location.hash || window.location.pathname !== entry.path)) {
  window.history.replaceState(window.history.state, '', entry.path);
}

export function takeOperatorLink() {
  const link = entry?.operator ?? null;
  if (entry) delete entry.operator;
  return link;
}

export function takeCustomerLink() {
  const link = entry?.customer ?? null;
  if (entry) delete entry.customer;
  return link;
}
