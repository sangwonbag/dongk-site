import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from 'node:process';

const present = value => typeof value === 'string' && value.trim().length > 0;
const first = (...values) => values.find(present);

export function isHostedBuild(env) {
  return ['1', 'true'].includes(String(env.VERCEL).toLowerCase()) ||
    ['preview', 'production'].includes(env.VERCEL_ENV) ||
    ['1', 'true'].includes(String(env.CI).toLowerCase()) ||
    env.NODE_ENV === 'production';
}

function publicKey(value) {
  if (!present(value)) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  try {
    const parts = value.split('.');
    return parts.length === 3 && parts[0].startsWith('eyJ') &&
      JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role === 'anon';
  } catch { return false; }
}

function httpsOrigin(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export function checkBuildEnv(env = process.env) {
  const mode = env.SEO_CATALOG_MODE || 'live';
  const hosted = isHostedBuild(env);
  const vercel = ['1', 'true'].includes(String(env.VERCEL).toLowerCase()) ||
    ['preview','production'].includes(env.VERCEL_ENV);
  const errors = [];
  if (!['live', 'local', 'fixture'].includes(mode)) errors.push('Invalid SEO_CATALOG_MODE.');
  if (hosted && mode !== 'live') errors.push('Offline SEO_CATALOG_MODE is not permitted for production, preview, or CI.');

  // A Vite bundle requires VITE_* values. Server-only aliases are insufficient.
  if (vercel) {
    if (!present(env.VITE_SUPABASE_URL)) errors.push('Missing VITE_SUPABASE_URL.');
    if (!present(env.VITE_SUPABASE_ANON_KEY)) errors.push('Missing VITE_SUPABASE_ANON_KEY.');
  }

  const seoUrl = first(env.SUPABASE_URL, env.VITE_SUPABASE_URL);
  const seoKey = first(env.SUPABASE_PUBLISHABLE_KEY, env.SUPABASE_ANON_KEY, env.VITE_SUPABASE_ANON_KEY);
  if (mode === 'live') {
    if (!seoUrl) errors.push('Missing SEO Supabase URL (SUPABASE_URL or VITE_SUPABASE_URL).');
    else if (!httpsOrigin(seoUrl)) errors.push('SEO Supabase URL must be a credential-free HTTPS origin.');
    if (!seoKey) errors.push('Missing SEO public key (SUPABASE_PUBLISHABLE_KEY, SUPABASE_ANON_KEY or VITE_SUPABASE_ANON_KEY).');
    else if (!publicKey(seoKey)) errors.push('SEO key must be an anon JWT or sb_publishable_ key, not a service-role/secret key.');
  }
  if (present(env.VITE_SUPABASE_URL) && !httpsOrigin(env.VITE_SUPABASE_URL)) {
    errors.push('VITE_SUPABASE_URL must be a credential-free HTTPS origin.');
  }
  if (present(env.VITE_SUPABASE_ANON_KEY) && !publicKey(env.VITE_SUPABASE_ANON_KEY)) {
    errors.push('VITE_SUPABASE_ANON_KEY must be an anon JWT or sb_publishable_ key, never a privileged key.');
  }
  if (mode === 'live' && httpsOrigin(seoUrl) && httpsOrigin(env.VITE_SUPABASE_URL) &&
      httpsOrigin(seoUrl) !== httpsOrigin(env.VITE_SUPABASE_URL)) {
    errors.push('SEO and storefront point to different Supabase origins.');
  }
  return errors;
}

// Match the existing SEO loader's .env.local then .env precedence.
// Already-injected process/CI environment variables are not overwritten.
function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const filename of ['.env.local', '.env']) {
    const file = path.join(root, filename);
    if (existsSync(file)) loadEnvFile(file);
  }
  const errors = checkBuildEnv();
  const target = ['preview','production','development'].includes(process.env.VERCEL_ENV)
    ? process.env.VERCEL_ENV : 'local/CI';
  if (errors.length) {
    console.error('[Build env] ' + target + ': ' + errors.join(' '));
    console.error('[Build env] Configure public keys in the Vercel target/branch or local environment. No values will be logged.');
    process.exitCode = 1;
  } else {
    console.log('[Build env] Configuration preflight passed (' + target + '); network validation occurs in live SEO build.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
