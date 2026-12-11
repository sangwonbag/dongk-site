/**
 * Safe Redirect URL Validator
 * Prevents open-redirect vulnerabilities by allowing only internal relative paths.
 */
export const getSafeRedirectUrl = (rawUrl, fallback = '/') => {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || /[\\\r\n\t]/.test(trimmed)) return fallback;
  try {
    // Parse the path the same way a browser does, including normalized dot segments.
    const origin = 'https://dkfloor.co.kr';
    const target = new URL(trimmed, origin);
    const path = decodeURIComponent(target.pathname);
    if (target.origin !== origin || path.startsWith('//') || path.includes('\\')) return fallback;
    if (/^\/(?:login(?:-callback)?|auth\/callback)(?:\/|$)/i.test(path)) return fallback;
    return target.pathname + target.search + target.hash;
  } catch {
    return fallback;
  }
};

export function getLoginDestination(rawRedirect, role, pendingOrder = false) {
  const destination = getSafeRedirectUrl(rawRedirect, '');
  const isAdmin = role === 'admin' || role === 'staff';
  // An explicit link from an administrator email takes priority over an old checkout draft.
  if (/^\/admin(?:-orders)?(?:[/?#]|$)/i.test(destination)) return isAdmin ? destination : '/';
  if (pendingOrder) return '/checkout';
  return destination || (isAdmin ? '/admin' : '/');
}
