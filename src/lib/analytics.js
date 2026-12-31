import { supabase } from './supabaseClient.js';
import { getCurrentUser } from './auth.js';
import { trafficConsentEpoch, trafficPath, TRAFFIC_TAB_KEY, classifyTrafficSource } from './trafficPreferences.js';

// Keep only the allowlisted source bucket in memory before consent.
const firstSource = typeof window !== 'undefined'
  ? classifyTrafficSource(window.location.href, document.referrer) : 'direct_unknown';

function visit() {
  try {
    if (typeof window === 'undefined' || window.location.hostname !== 'dkfloor.co.kr' || !supabase) return null;
    if (['admin','staff','operator','worker'].includes(getCurrentUser()?.role)) return null;
    const epoch = trafficConsentEpoch(localStorage);
    if (!epoch) return null;
    let state = JSON.parse(sessionStorage.getItem(TRAFFIC_TAB_KEY));
    if (!state || state.epoch !== epoch || Date.now() - state.startedAt > 86400000) {
      state = { id: crypto.randomUUID(), epoch, startedAt: Date.now(), source: firstSource, ready: false };
      sessionStorage.setItem(TRAFFIC_TAB_KEY, JSON.stringify(state));
    }
    return state;
  } catch { return null; }
}
async function record(path, event, key = null) {
  try {
    const state = visit();
    if (!state || !path) return;
    const { data, error } = await supabase.rpc('dk_record_journey', {
      p_visit_id: state.id, p_source: state.source, p_path: path, p_event: event, p_product_key: key
    });
    if (!error && data === true && visit()?.id === state.id) {
      sessionStorage.setItem(TRAFFIC_TAB_KEY, JSON.stringify({ ...state, ready: true }));
    }
  } catch { /* analytics must never block business operations */ }
}
export async function logPageView(pathname) {
  const path = trafficPath(pathname);
  if (!path) return;
  await record(path, 'page');
  if (path === '/materials/detail') {
    try {
      const key = decodeURIComponent(pathname.replace(/\/+$/, '').split('/').pop());
      if (/^[\p{L}\p{N}_.-]{1,180}$/u.test(key)) await record(path, 'product_view', key);
    } catch { /* bad URL */ }
  }
}
export function logCartAdd(item) {
  const path = typeof window !== 'undefined' && trafficPath(window.location.pathname);
  const key = String(item?.product_id ?? item?.productId ?? item?.id ?? '');
  if (path && /^[\p{L}\p{N}_.-]{1,180}$/u.test(key)) void record(path,'cart_add',key);
}
export function trafficInsertFields() {
  const state = visit();
  return state?.ready ? { dk_traffic_visit_input: state.id } : {};
}
