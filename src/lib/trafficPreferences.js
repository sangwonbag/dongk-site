export const COOKIE_CONSENT_KEY = 'dk_cookie_consent';
export const TRAFFIC_TAB_KEY = 'dk_traffic_tab_v2';
export const TRAFFIC_CONSENT_EVENT = 'dk-traffic-consent-changed';

export function readTrafficConsent(storage) {
  try {
    const value = JSON.parse(storage.getItem(COOKIE_CONSENT_KEY));
    return value?.trafficVersion === 2 && value.analytics === true;
  } catch {
    return false;
  }
}

const direct = new Set(['/', '/materials', '/samplebooks', '/cases', '/guide', '/estimate/request']);
export function trafficPath(pathname) {
  if (typeof pathname !== 'string' || /[?#]/.test(pathname)) return null;
  const path = pathname.replace(/\/+$/, '') || '/';
  if (direct.has(path)) return path;
  if (path === '/estimate' || path === '/quote') return '/estimate/request';
  if (/^\/materials\/[^/]+$/.test(path)) return '/materials/detail';
  if (/^\/guide\/[^/]+$/.test(path)) return '/guide/detail';
  return null;
}

export function saveTrafficConsent(enabled, storage, sessions) {
  let prev;
  try { prev = JSON.parse(storage.getItem(COOKIE_CONSENT_KEY)); } catch { prev = {}; }
  storage.setItem(COOKIE_CONSENT_KEY, JSON.stringify({
    ...prev, necessary: true, analytics: enabled, marketing: false,
    consentedAt: new Date().toISOString(), trafficVersion: 2
  }));
  if (!enabled) sessions.removeItem(TRAFFIC_TAB_KEY);
}
