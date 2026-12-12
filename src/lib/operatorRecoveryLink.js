// Capture the Auth redirect before the storefront client or router can persist it.
// Only a one-use, in-memory reference is retained. Reloading requires a new link.
export const OPERATOR_PASSWORD_PATH = '/operator/password';

export function parseOperatorLink(url) {
  const hash = new URLSearchParams(url.hash.slice(1));
  const query = url.searchParams;
  const type = hash.get('type') || query.get('type');
  const dedicated = url.pathname.replace(/\/$/, '') === OPERATOR_PASSWORD_PATH;
  // Supabase can fall back to the site's root when a redirect is disallowed.
  if (!dedicated && !(url.pathname === '/' && type === 'recovery')) return null;
  if (hash.has('error') || query.has('error') || hash.has('error_code') || query.has('error_code')) {
    return { invalid: true };
  }
  if (type === 'recovery') {
    const tokenHash = query.get('token_hash');
    if (tokenHash) return { tokenHash };
    const access = hash.get('access_token');
    const refresh = hash.get('refresh_token');
    if (access && refresh) return { access, refresh };
    return { invalid: true };
  }
  return type || hash.size || query.has('code') || query.has('token_hash') ? { invalid: true } : {};
}

let pending = null;
if (typeof window !== 'undefined' && window.location?.href) {
  pending = parseOperatorLink(new URL(window.location.href));
  if (pending && (window.location.search || window.location.hash || window.location.pathname !== OPERATOR_PASSWORD_PATH)) {
    window.history.replaceState(null, '', OPERATOR_PASSWORD_PATH);
  }
}

export const isOperatorPasswordEntry = pending !== null;

export function takeOperatorLink() {
  const link = pending;
  pending = null;
  return link;
}
