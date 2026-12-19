export const COOKIE_CONSENT_KEY = 'dk_cookie_consent';
export const TRAFFIC_TAB_KEY = 'dk_traffic_tab_v3';
export const TRAFFIC_CONSENT_EVENT = 'dk-traffic-consent-changed';

export function trafficConsentEpoch(storage) {
  try {
    const value = JSON.parse(storage.getItem(COOKIE_CONSENT_KEY));
    return value?.trafficVersion === 3 && value.analytics === true && typeof value.consentedAt === 'string' ? value.consentedAt : null;
  } catch { return null; }
}
export const readTrafficConsent = storage => Boolean(trafficConsentEpoch(storage));

const direct = new Set(['/', '/materials', '/samplebooks', '/cases', '/guide', '/estimate/request', '/cart', '/checkout']);
export function trafficPath(pathname) {
  if (typeof pathname !== 'string' || /[?#]/.test(pathname)) return null;
  const path = pathname.replace(/\/+$/, '') || '/';
  if (direct.has(path)) return path;
  if (path === '/estimate' || path === '/quote') return '/estimate/request';
  if (/^\/materials\/[^/]+$/.test(path)) return '/materials/detail';
  if (/^\/guide\/[^/]+$/.test(path)) return '/guide/detail';
  return null;
}

const channels = ['google','naver','daum','bing','chatgpt','instagram','facebook','threads','kakao','youtube'];
export function classifyTrafficSource(url, referrer) {
  try {
    const page = new URL(url);
    const rawSource = (page.searchParams.get('utm_source') || '').toLowerCase();
    const medium = (page.searchParams.get('utm_medium') || '').toLowerCase();
    let ref = '';
    try { ref = new URL(referrer).hostname.toLowerCase(); } catch { /* direct */ }
    const matches = domain => ref === domain || ref.endsWith('.' + domain);
    const refSource = matches('google.com') || matches('google.co.kr') ? 'google'
      : matches('naver.com') ? 'naver' : matches('daum.net') ? 'daum'
      : matches('bing.com') ? 'bing' : matches('chatgpt.com') || matches('openai.com') ? 'chatgpt'
      : matches('instagram.com') ? 'instagram' : matches('facebook.com') || matches('fb.com') ? 'facebook'
      : matches('threads.net') || matches('threads.com') ? 'threads' : matches('kakao.com') ? 'kakao'
      : matches('youtube.com') || matches('youtu.be') ? 'youtube' : null;
    const channel = channels.includes(rawSource) ? rawSource : refSource;
    if (page.searchParams.has('gclid')) return 'paid_google';
    if (page.searchParams.has('n_media') && page.searchParams.has('n_query')) return 'paid_naver';
    if (/^(cpc|ppc|paid|paid_search|paid_social|display)$/.test(medium))
      return channel === 'google' ? 'paid_google' : channel === 'naver' ? 'paid_naver' : 'paid_other';
    return channel || (ref && !matches('dkfloor.co.kr') ? 'other_referral' : 'direct_unknown');
  } catch { return 'direct_unknown'; }
}

export function saveTrafficConsent(enabled, storage, sessions) {
  let prev;
  try { prev = JSON.parse(storage.getItem(COOKIE_CONSENT_KEY)); } catch { prev = {}; }
  storage.setItem(COOKIE_CONSENT_KEY, JSON.stringify({
    ...prev, necessary: true, analytics: enabled, marketing: false,
    consentedAt: new Date().toISOString(), trafficVersion: 3
  }));
  sessions.removeItem(TRAFFIC_TAB_KEY);
}
