import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { isKakaoCallbackUrl, readKakaoCallback, resolveKakaoSession } from '../src/lib/kakaoCallback.js';

const base = 'https://shop.example.invalid';
const social = '#access_token=social&refresh_token=ephemeral&token_type=bearer&expires_in=3600';
const parse = path => readKakaoCallback(new URL(path, base));

test('Kakao recognizes only the two callback paths and requires complete implicit evidence', () => {
  for (const path of ['/login-callback', '/auth/callback', '/AUTH/CALLBACK/']) {
    assert.equal(isKakaoCallbackUrl(new URL(path, base)), true);
    assert.deepEqual(parse(path + '?redirect=%2Forders' + social), { access: 'social' });
    assert.deepEqual(parse(path + '?code=one-use&redirect=%2Forders'), { code: 'one-use' });
  }
  for (const path of ['/', '/login-callback/extra', '/reset-password', '/operator/password']) {
    assert.equal(isKakaoCallbackUrl(new URL(path, base)), false);
    assert.equal(parse(path + social), null);
  }
  for (const hash of ['#access_token=social', '#access_token=social&refresh_token=ephemeral',
    social.replace('&token_type=bearer', ''), social.replace('&expires_in=3600', '')]) {
    assert.equal(parse('/login-callback' + hash), null);
  }
});

test('Kakao rejects duplicate credentials, including optional provider and expiry fields', () => {
  for (const extra of ['access_token=other', 'refresh_token=other', 'token_type=bearer',
    'expires_in=3600', 'provider_token=one&provider_token=two',
    'provider_refresh_token=one&provider_refresh_token=two',
    'expires_at=9999999999&expires_at=9999999999']) {
    assert.equal(parse('/login-callback' + social + '&' + extra), null, extra);
  }
  for (const query of ['?code=one&code=two', '?code=', '?code=%20', '?code=%20one']) {
    assert.equal(parse('/auth/callback' + query), null, query);
  }
});

test('Kakao rejects mixed grant formats and auth credentials in the wrong URL component', () => {
  for (const value of ['?code=one' + social, '?access_token=other' + social,
    '?refresh_token=other' + social, '?expires_in=1' + social,
    '?token_hash=fixture' + social, '?code=one#refresh_token=other',
    '?code=one#token_hash=fixture', social + '&code=one', social + '&token_hash=fixture']) {
    assert.equal(parse('/login-callback' + value), null, value);
  }
});

test('Kakao rejects typed non-OAuth links, cancellation, blank tokens and invalid lifetimes', () => {
  for (const extra of ['type=recovery', 'type=signup', 'type=magiclink', 'type=',
    'error=', 'error_code=otp_expired', 'error_description=cancelled']) {
    assert.equal(parse('/login-callback?' + extra + social), null, extra);
    assert.equal(parse('/login-callback' + social + '&' + extra), null, extra);
  }
  for (const value of [social.replace('social', '%20'), social.replace('ephemeral', '%20ephemeral'),
    social.replace('3600', '0'), social.replace('3600', '-1'), social.replace('3600', 'NaN'),
    social.replace('3600', '3600x'), social.replace('3600', 'Infinity'),
    social + '&expires_at=1', social + '&expires_at=NaN']) {
    assert.equal(parse('/login-callback' + value), null, value);
  }
});

let visitNumber = 0;
async function boot(path) {
  const savedWindow = globalThis.window;
  const savedUrl = process.env.VITE_SUPABASE_URL;
  const savedKey = process.env.VITE_SUPABASE_ANON_KEY;
  const location = new URL(path, base);
  const state = { idx: 0 };
  const sequence = ++visitNumber;
  globalThis.window = { location, history: { state, replaceState(value, _title, path) {
    assert.equal(value, state);
    location.href = new URL(path, location).href;
  } } };
  process.env.VITE_SUPABASE_URL = 'https://fixture.example.invalid';
  process.env.VITE_SUPABASE_ANON_KEY = 'offline-only';
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '@supabase/supabase-js') {
        return { shortCircuit: true, url: 'data:text/javascript,export function createClient(url,key,options){return {options}}' };
      }
      if (specifier === './operatorRecoveryLink.js' && context.parentURL.includes('supabaseClient.js?')) {
        return next(specifier + '?kakao-bootstrap=' + sequence, context);
      }
      return next(specifier, context);
    }
  });
  try {
    const mod = await import('../src/lib/supabaseClient.js?kakao-bootstrap=' + sequence);
    const proof = mod.takeKakaoCallback();
    assert.equal(mod.takeKakaoCallback(), null, 'callback proof is one-use');
    return { detect: mod.supabase.options.auth.detectSessionInUrl, proof, path: location.pathname };
  } finally {
    hooks.deregister();
    if (savedWindow === undefined) delete globalThis.window;
    else globalThis.window = savedWindow;
    if (savedUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = savedUrl;
    if (savedKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = savedKey;
  }
}

test('storefront bootstrap never adopts an invalid, missing or mixed Kakao callback', async () => {
  for (const path of ['/login-callback', '/auth/callback#error=access_denied',
    '/login-callback' + social + '&refresh_token=duplicate',
    '/login-callback?code=one' + social,
    '/login-callback?access_token=other' + social,
    '/auth/callback' + social + '&type=signup']) {
    const result = await boot(path);
    assert.equal(result.detect, false, path);
    assert.equal(result.proof, null, path);
  }
});

test('code callback disables SDK autodetection and is exchanged exactly once', async () => {
  const result = await boot('/auth/callback?code=one-use&redirect=%2Forders');
  assert.equal(result.detect, false);
  assert.deepEqual(result.proof, { code: 'one-use' });
  const calls = [];
  const session = { user: { id: 'kakao-user' }, access_token: 'new' };
  const auth = {
    async exchangeCodeForSession(code) { calls.push(code); return { data: { session } }; },
    async getSession() { assert.fail('must not fall back to the previous account'); }
  };
  assert.equal(await resolveKakaoSession(auth, result.proof), session);
  assert.deepEqual(calls, ['one-use']);
  for (const response of [{ error: { code: 'invalid_grant' } }, { data: { session: null } }]) {
    await assert.rejects(resolveKakaoSession({ ...auth, exchangeCodeForSession: async () => response }, result.proof));
  }
});

test('normal implicit Kakao, root, signup and explicit recovery preserve their separate bootstrap rules', async () => {
  const normal = await boot('/login-callback?redirect=%2Forders' + social);
  assert.equal(normal.detect, true);
  assert.deepEqual(normal.proof, { access: 'social' });
  for (const path of ['/', '/#type=signup', '/?code=outside-callback']) {
    const result = await boot(path);
    assert.equal(result.detect, true, path);
    assert.equal(result.proof, null, path);
  }
  for (const path of ['/reset-password', '/account/update-password', '/operator/password',
    '/login-callback#type=recovery&access_token=fixture&refresh_token=temporary']) {
    const result = await boot(path);
    assert.equal(result.detect, false, path);
    assert.equal(result.proof, null, path);
  }
});
