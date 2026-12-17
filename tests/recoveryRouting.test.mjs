import test from 'node:test';
import assert from 'node:assert/strict';
import { readKakaoCallback, resolveKakaoSession } from '../src/lib/kakaoCallback.js';
import { getSafeRedirectUrl } from '../src/utils/urlUtils.js';

const origin = 'https://store.example.invalid';
const pair = '#type=recovery&access_token=fixture&refresh_token=ephemeral';
const otp = '?type=recovery&token_hash=fixture';
const expired = '#error=access_denied&error_code=otp_expired&error_description=expired';
const social = '#access_token=social&refresh_token=temporary&token_type=bearer&expires_in=3600';
let page = 0;
async function visit(path) {
  const location = new URL(path, origin);
  const state = { idx: 1 };
  const prior = globalThis.window;
  const writes = [];
  globalThis.window = { location, history: { state, replaceState(saved, _title, uri) {
    assert.equal(saved, state);
    location.href = new URL(uri, location).href;
    writes.push(uri);
  } } };
  try {
    const mod = await import('../src/lib/operatorRecoveryLink.js?test=' + ++page);
    return { mod, writes, path: location.pathname + location.search + location.hash };
  } finally {
    if (prior === undefined) delete globalThis.window;
    else globalThis.window = prior;
  }
}

test('lost destination: never claim a role, persist credentials or consume a recovery session', async () => {
  for (const suffix of [pair, otp, expired, expired + '&type=recovery', '?type=recovery&code=untrusted']) {
    const { mod, writes } = await visit('/' + suffix);
    assert.deepEqual(writes, ['/reset-password']);
    assert.equal(mod.isOperatorPasswordEntry, false);
    assert.equal(mod.isRecoveryEntry, true);
    assert.equal(mod.takeOperatorLink(), null);
    assert.deepEqual(mod.takeCustomerLink(), { invalid: true, ambiguous: true });
    assert.equal(mod.takeCustomerLink(), null);
  }
});

test('operator and customer URLs are cleaned and consumed only by their own page, once', async () => {
  for (const path of ['/operator/password', '/reset-password', '/account/update-password']) {
    const admin = path === '/operator/password';
    for (const suffix of [pair, otp]) {
      const { mod, writes } = await visit(path + '/' + suffix);
      assert.deepEqual(writes, [path]);
      assert.equal(mod.isOperatorPasswordEntry, admin);
      const take = admin ? mod.takeOperatorLink : mod.takeCustomerLink;
      assert.equal((admin ? mod.takeCustomerLink : mod.takeOperatorLink)(), null);
      assert.deepEqual(take(), suffix === otp ? { tokenHash: 'fixture' } : { access: 'fixture', refresh: 'ephemeral' });
      assert.equal(take(), null);
      assert.equal(mod.isRecoveryEntry, true);
    }
  }
});

test('expiry, mixed formats, ambiguous fields and incomplete links cannot open a form', async () => {
  for (const suffix of [expired, '?error_description=expired' + pair, '#type=recovery', '?code=code',
    '?token_hash=one' + pair, '?type=signup' + pair, pair + '&type=recovery',
    '#type=recovery&access_token=only', pair + '&expires_at=1', pair + '&refresh_token=duplicate']) {
    const a = await visit('/operator/password' + suffix);
    const b = await visit('/reset-password' + suffix);
    assert.deepEqual(a.mod.takeOperatorLink(), { invalid: true });
    assert.deepEqual(b.mod.takeCustomerLink(), { invalid: true });
    assert.equal(a.path, '/operator/password');
    assert.equal(b.path, '/reset-password');
  }
});

test('reload without proof: administrator can re-request, customer cannot use existing login', async () => {
  assert.deepEqual((await visit('/operator/password')).mod.takeOperatorLink(), {});
  for (const path of ['/reset-password', '/account/update-password']) {
    assert.deepEqual((await visit(path)).mod.takeCustomerLink(), { invalid: true });
  }
});

test('ordinary root, signup, orders and Kakao callbacks are untouched by the recovery handler', async () => {
  for (const path of ['/', '/#orders', '/#type=signup', '/#type=signup&error_code=otp_expired',
    '/?code=example', '/' + social, '/login-callback?redirect=%2Forders' + social,
    '/auth/callback?code=demo', '/auth/callback#error=access_denied', '/login-callback?error=cancelled']) {
    const { mod, writes, path: actual } = await visit(path);
    assert.equal(mod.isRecoveryEntry, false);
    assert.equal(mod.takeCustomerLink(), null);
    assert.equal(mod.takeOperatorLink(), null);
    assert.deepEqual(writes, []);
    assert.equal(actual, path);
  }
});

const parse = path => readKakaoCallback(new URL(path, origin));
const session = { access_token: 'social', user: { id: 'user-k' } };
const callbackAuth = {
  async initialize() { return { error: null }; },
  async getSession() { return { data: { session } }; }
};
test('Kakao implicit callback uses the same session and preserves an internal destination', async () => {
  for (const path of ['/login-callback', '/auth/callback']) {
    const input = parse(path + '?redirect=%2Forders' + social);
    assert.equal(await resolveKakaoSession(callbackAuth, input), session);
  }
  assert.equal(getSafeRedirectUrl('/orders?view=all'), '/orders?view=all');
  assert.equal(getSafeRedirectUrl('https://other.invalid/'), '/');
  assert.equal(getSafeRedirectUrl('//other.invalid/'), '/');
});

test('Kakao errors, cancellation, missing proof, stale session and SDK errors cannot reuse an old login', async () => {
  for (const suffix of ['', '?error=cancelled', expired, '#error=access_denied', pair, '?code=demo' + social]) {
    await assert.rejects(resolveKakaoSession(callbackAuth, parse('/login-callback' + suffix)));
  }
  await assert.rejects(resolveKakaoSession(callbackAuth, { access: 'different' }));
  await assert.rejects(resolveKakaoSession({ ...callbackAuth, initialize: async () => ({ error: {} }) }, { access: 'social' }));
});

test('Kakao authorization code succeeds once or fails without consulting a cached session', async () => {
  const callback = parse('/auth/callback?code=code');
  let exchanges = 0;
  const auth = { async exchangeCodeForSession(value) {
    assert.equal(value, 'code');
    exchanges++;
    return { data: { session } };
  } };
  assert.equal(await resolveKakaoSession(auth, callback), session);
  assert.equal(exchanges, 1);
  for (const response of [{ error: { code: 'invalid' } }, { data: { session: null } }]) {
    await assert.rejects(resolveKakaoSession({ ...callbackAuth, exchangeCodeForSession: async () => response }, callback));
  }
});

test('misdirected recovery on either Kakao callback cannot be adopted by the shopping SDK', async () => {
  for (const path of ['/login-callback', '/auth/callback']) {
    const { mod, writes } = await visit(path + pair);
    assert.deepEqual(writes, ['/reset-password']);
    assert.equal(mod.isRecoveryEntry, true);
    assert.equal(mod.takeOperatorLink(), null);
    assert.deepEqual(mod.takeCustomerLink(), { invalid: true, ambiguous: true });
  }
});
