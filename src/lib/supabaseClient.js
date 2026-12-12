import { isOperatorPasswordEntry } from './operatorRecoveryLink.js';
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

let supabase = null;

if (supabaseUrl && supabaseAnonKey) {
  supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { detectSessionInUrl: !isOperatorPasswordEntry }
  });
} else {
  console.warn('Supabase URL or Anon Key is missing. Supabase client is not initialized.');
}

export { supabase };
