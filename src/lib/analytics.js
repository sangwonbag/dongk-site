import { supabase } from './supabaseClient';
import { isAdmin } from './auth';
import { readTrafficConsent, trafficPath, TRAFFIC_TAB_KEY } from './trafficPreferences';

export const logPageView = async (pathname) => {
  try {
    if (window.location.hostname !== 'dkfloor.co.kr' || !supabase || isAdmin() || !readTrafficConsent(localStorage)) return;
    const path = trafficPath(pathname);
    if (!path) return;
    let visit = sessionStorage.getItem(TRAFFIC_TAB_KEY);
    if (!visit) {
      visit = crypto.randomUUID();
      sessionStorage.setItem(TRAFFIC_TAB_KEY, visit);
    }
    // Analytics never blocks navigation or quote submission.
    const { error } = await supabase.rpc('dk_record_page_view', { p_visit_id: visit, p_path: path });
    if (error) console.warn('[Analytics] Visit could not be recorded:', error.code);
  } catch {
    // Storage may be disabled.
  }
};
