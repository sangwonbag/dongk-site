import { isRecoveryEntry } from './operatorRecoveryLink.js';
import { isKakaoCallbackUrl, readKakaoCallback } from './kakaoCallback.js';
import { createClient } from '@supabase/supabase-js';

const getEnv = (key) => {
  if (globalThis.process?.env?.[key]) {
    return globalThis.process.env[key];
  }
  if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
    return import.meta.env[key];
  }
  return null;
};

const supabaseUrl = getEnv('VITE_SUPABASE_URL') || getEnv('SUPABASE_URL');
const supabaseAnonKey = getEnv('VITE_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY');

const callbackUrl = typeof window !== 'undefined' && window.location?.href
  ? new URL(window.location.href) : null;
let pendingKakao = callbackUrl ? readKakaoCallback(callbackUrl) : null;
const kakaoEntry = callbackUrl && isKakaoCallbackUrl(callbackUrl);
// Only a validated implicit callback may initialize the storefront from its URL.
// Code callbacks are exchanged explicitly once; invalid callbacks keep the old session.
const detectSessionInUrl = !isRecoveryEntry && (!kakaoEntry || Boolean(pendingKakao?.access));

export function takeKakaoCallback() {
  const callback = pendingKakao;
  pendingKakao = null;
  return callback;
}

let supabase = null;

if (supabaseUrl && supabaseAnonKey) {
  supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { detectSessionInUrl }
  });
} else {
  console.warn('Supabase URL or Anon Key is missing. Supabase client is not initialized.');
}

export { supabase };
