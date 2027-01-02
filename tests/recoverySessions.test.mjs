import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

// Node 22.15+ or 24. Import the actual auth helpers with an in-memory client only.
// Do not read secrets, run a real reset request, or invoke the SDK over a network.
const shop = { sent: [], profile: null, reads: 0,
  from(name) {
    shop.reads++;
    assert.equal(name, 'profiles');
    return {
      select() { return this; }, or() { return this; }, limit() { return this; },
      async maybeSingle() { return { data: shop.profile }; }
    };
  },
  auth: { async resetPasswordForEmail(...args) { shop.sent.push(args); return {}; } }
};
globalThis.__fixtureShop = shop;
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === '@supabase/supabase-js') {
      return { shortCircuit: true, url: 'data:text/javascript,export function createClient(){ throw Error("offline") }' };
    }
    if (name.endsWith('/supabaseClient.js')) {
      return { shortCircuit: true, url: 'data:text/javascript,export const supabase=globalThis.__fixtureShop' };
    }
    return next(name, context);
  }
});
const { openCustomerRecovery, releaseTemporary, openRecovery } = await import('../src/services/recoverySession.js');
const { openOperatorRecovery, finishOperatorRecovery } = await import('../src/services/operatorPassword.js');
const { requestPasswordReset, updatePasswordWithSession } = await import('../src/lib/auth.js');
hooks.deregister();
delete globalThis.__fixtureShop;

function fixture() {
  const f = { id: 'customer-B', saved: [], synced: [], logout: [], proof: 0, rpc: 0, granted: true,
    syncError: false, expired: false, failProof: false, exchanges: 0, otp: 0 };
  const user = () => ({ id: f.id, email: 'fixture@example.invalid' });
  const session = () => ({ data: { session: { user: user(), access_token: 'fixture', expires_at: Date.now() / 1000 + 300 } } });
  f.client = {
    auth: {
      async getUser(access) {
        if (access) { assert.equal(access, 'fixture'); f.proof++; }
        return f.failProof ? { error: { code: 'expired' } } : { data: { user: user() } };
      },
      async verifyOtp(input) {
        f.otp++;
        assert.deepEqual(input, { type: 'recovery', token_hash: 'demo' });
        return f.expired ? { error: { code: 'otp_expired' } } : session();
      },
      async setSession(input) {
        f.exchanges++;
        assert.deepEqual(input, { access_token: 'fixture', refresh_token: 'temporary' });
        return session();
      },
      async signOut(options) { f.logout.push(options); },
      async updateUser() { f.saved.push(f.id); return { data: { user: user() } }; }
    },
    from(table) {
      assert.equal(table, 'profiles');
      return {
        update(values) { assert.match(values.password, /^[0-9a-f]{64}$/); return this; },
        eq(key, id) { assert.equal(key, 'id'); f.synced.push(id); return this; },
        select(name) { assert.equal(name, 'id'); return this; },
        async maybeSingle() { return { data: f.syncError ? null : { id: f.id } }; }
      };
    },
    async rpc(name) {
      assert.equal(name, 'dk_has_inquiry_access');
      f.rpc++;
      return { data: f.granted };
    }
  };
  return f;
}

const pair = { access: 'fixture', refresh: 'temporary' };
const otp = { tokenHash: 'demo' };

test('reset requests use the customer path without consulting or disclosing the profile provider', async () => {
  globalThis.window = { location: new URL('https://shop.example.invalid') };
  try {
    const address = 'customer@example.invalid';
    assert.equal((await requestPasswordReset(address)).success, true);
    assert.deepEqual(shop.sent, [[address, { redirectTo: 'https://dkfloor.co.kr/reset-password' }]]);
    shop.profile = { memo: 'OAuth: kakao' };
    const result = await requestPasswordReset('kakao@example.invalid');
    assert.equal(result.isKakao, undefined);
    assert.equal(result.success, true);
    assert.equal(shop.reads, 0);
    assert.equal(shop.sent.length, 2);
  } finally { delete globalThis.window; }
});

test('customer proof and save stay on B with local cleanup, no operator RPC', async () => {
  for (const link of [otp, pair]) {
    const f = fixture();
    const recovery = await openCustomerRecovery(link, () => f.client);
    assert.equal(recovery.id, 'customer-B');
    assert.equal(f.otp + f.exchanges, 1);
    assert.equal(f.proof, link === otp ? 0 : 1);
    assert.equal((await updatePasswordWithSession('fixture-value', recovery)).success, true);
    assert.deepEqual(f.saved, ['customer-B']);
    assert.deepEqual(f.synced, []);
    assert.equal(f.rpc, 0);
    await releaseTemporary(recovery.client);
    assert.deepEqual(f.logout, [{ scope: 'local' }]);
  }
});

test('neither form opens for missing proof, OTP rejection or expired original access', async () => {
  for (const open of [openOperatorRecovery, openCustomerRecovery]) {
    let created = 0;
    for (const link of [null, {}, { invalid: true }, { access: 'one' }]) {
      await assert.rejects(open(link, () => { created++; }), { code: 'expired' });
    }
    assert.equal(created, 0);
    for (const link of [otp, pair]) {
      const f = fixture();
      f.expired = f.failProof = true;
      await assert.rejects(open(link, () => f.client), { code: 'expired' });
      assert.equal(f.exchanges, 0);
      assert.deepEqual(f.saved, []);
      assert.deepEqual(f.logout, [{ scope: 'local' }]);
    }
  }
});

test('customer save rejects missing proof, switched identity and expiry before save', async () => {
  assert.equal((await updatePasswordWithSession('fixture-value')).expired, true);
  for (const mode of ['identity', 'expired', 'revoked']) {
    const f = fixture();
    const recovery = await openCustomerRecovery(otp, () => f.client);
    if (mode === 'identity') f.id = 'shop-A';
    if (mode === 'expired') recovery.expiresAt = 1;
    if (mode === 'revoked') f.failProof = true;
    assert.equal((await updatePasswordWithSession('fixture-value', recovery)).expired, true);
    assert.deepEqual(f.saved, []);
    assert.deepEqual(f.synced, []);
  }
});

test('operator access is required at both open and save, and respects session expiry', async () => {
  for (const mode of ['denied', 'revoked', 'expired']) {
    const f = fixture();
    if (mode === 'denied') {
      f.granted = false;
      await assert.rejects(openOperatorRecovery(pair, () => f.client), { code: 'no_operator' });
      assert.deepEqual(f.logout, [{ scope: 'local' }]);
    } else {
      const recovery = await openOperatorRecovery(pair, () => f.client);
      if (mode === 'expired') recovery.expiresAt = 1;
      else f.granted = false;
      await assert.rejects(finishOperatorRecovery(recovery, 'fixture-value'), { code: mode === 'expired' ? 'expired' : 'no_operator' });
      assert.equal(f.rpc, mode === 'expired' ? 1 : 2);
    }
    assert.deepEqual(f.saved, []);
  }
});

test('customer recovery uses the Auth provider only; no credential copy to profiles', async () => {
  const f = fixture();
  let profileCalls = 0;
  f.client.from = () => { profileCalls++; throw Error('unexpected profile access'); };
  const recovery = await openCustomerRecovery(otp, () => f.client);
  assert.deepEqual(await updatePasswordWithSession('fixture-value', recovery), { success: true });
  assert.equal(profileCalls, 0);
  assert.equal(f.saved.length, 1);
});

test('a session expiring during the operator access check blocks the mock save', async () => {
  const f = fixture();
  const recovery = await openOperatorRecovery(otp, () => f.client);
  f.client.rpc = async () => {
    recovery.expiresAt = 1;
    return { data: true };
  };
  await assert.rejects(finishOperatorRecovery(recovery, 'fixture-value'), { code: 'expired' });
  assert.deepEqual(f.saved, []);
});

test('missing or invalid server expiry cannot authorize a customer or operator recovery', async () => {
  for (const open of [openOperatorRecovery, openCustomerRecovery]) {
    for (const expiresAt of [undefined, null, NaN, Infinity, 1]) {
      const f = fixture();
      f.client.auth.verifyOtp = async () => ({ data: { session: {
        user: { id: f.id, email: 'fixture@example.invalid' }, expires_at: expiresAt
      } } });
      await assert.rejects(open(otp, () => f.client), { code: 'expired' });
      assert.deepEqual(f.saved, []);
      assert.deepEqual(f.logout, [{ scope: 'local' }]);
    }
  }
});

test('expiry during the server identity check prevents returning a usable recovery', async () => {
  const f = fixture();
  const now = Date.now;
  try {
    await assert.rejects(openRecovery(otp, () => f.client, async (_client, id) => {
      Date.now = () => now() + 3600000;
      return { id, email: 'fixture@example.invalid' };
    }), { code: 'expired' });
    assert.deepEqual(f.logout, [{ scope: 'local' }]);
    assert.deepEqual(f.saved, []);
  } finally { Date.now = now; }
});

test('a refresh between access verification and session setup cannot extend the recovery link', async () => {
  for (const open of [openOperatorRecovery, openCustomerRecovery]) {
    const f = fixture();
    f.client.auth.setSession = async () => ({ data: { session: {
      user: { id: f.id, email: 'fixture@example.invalid' },
      access_token: 'newly-refreshed-token', expires_at: Date.now() / 1000 + 3600
    } } });
    await assert.rejects(open(pair, () => f.client), { code: 'expired' });
    assert.deepEqual(f.saved, []);
    assert.deepEqual(f.logout, [{ scope: 'local' }]);
  }
});
