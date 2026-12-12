import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOperatorLink } from '../src/lib/operatorRecoveryLink.js';
import {
  changeOperatorPassword, finishOperatorRecovery, openOperatorRecovery,
  passwordIssue, sendOperatorReset
} from '../src/services/operatorPassword.js';

const account = { id: 'example-id', email: 'example@example.test' };
function authFixture(id = account.id) {
  const user = { ...account, id };
  const result = { data: { session: { user }, user } };
  const updates = [], signouts = [], logins = [];
  let allowed = true;
  const client = {
    auth: {
      async getUser() { return { data: { user } }; },
      async signInWithPassword(input) { logins.push(input); return result; },
      async signOut(opts) { signouts.push(opts); },
      async updateUser(attrs) { updates.push(attrs); return { data: { user } }; },
      async setSession() { return result; },
      async verifyOtp() { return result; }
    },
    async rpc(name) { assert.equal(name, 'dk_has_inquiry_access'); return { data: allowed }; }
  };
  return { client, updates, signouts, logins, revoke: () => { allowed = false; } };
}

test('operator reset redirects stay isolated from ordinary sign-in and store password resets', () => {
  const parse = path => parseOperatorLink(new URL(path, 'https://example.test'));
  const data = '#type=recovery&access_token=example&refresh_token=temporary';
  assert.equal(parse('/reset-password' + data), null);
  assert.equal(parse('/login-callback#type=signup&access_token=example'), null);
  assert.equal(parse('/#type=signup'), null);
  assert.deepEqual(parse('/operator/password'), {});
  assert.deepEqual(parse('/operator/password' + data), { access: 'example', refresh: 'temporary' });
  assert.deepEqual(parse('/' + data), { access: 'example', refresh: 'temporary' });
  assert.deepEqual(parse('/operator/password?type=recovery&token_hash=fixture'), { tokenHash: 'fixture' });
  for (const suffix of ['#error=expired','#type=signup&access_token=example','#type=recovery','?code=invalid']) {
    assert.equal(parse('/operator/password' + suffix).invalid, true);
  }
});

test('email recovery only requests the dedicated redirect', async () => {
  const sent = [];
  const client = { auth: { async resetPasswordForEmail(...args) { sent.push(args); return {}; } } };
  await sendOperatorReset('  EXAMPLE@EXAMPLE.TEST ', 'https://example.test', client);
  assert.deepEqual(sent, [[account.email, { redirectTo: 'https://example.test/operator/password' }]]);
});

test('short and mismatched passwords cannot be submitted', async () => {
  const fixture = authFixture();
  assert.ok(passwordIssue('1234', '1234'));
  assert.ok(passwordIssue('abcdefghi','abcdefgjk'));
  await assert.rejects(changeOperatorPassword(fixture.client,'previous','1234',()=>fixture.client), {code:'weak_password'});
  assert.deepEqual(fixture.logins, []);
  assert.deepEqual(fixture.updates, []);
});

test('password change reauthenticates exactly the active administrator and closes that temporary session', async () => {
  const inbox = authFixture(), temporary = authFixture();
  await changeOperatorPassword(inbox.client,'previous','new-fixture',()=>temporary.client);
  assert.deepEqual(temporary.logins,[{email:account.email,password:'previous'}]);
  assert.deepEqual(temporary.updates,[{password:'new-fixture',current_password:'previous'}]);
  assert.deepEqual(temporary.signouts,[{scope:'local'}]);
  assert.deepEqual(inbox.updates,[]);
});

test('wrong current password, denied operator or different account never changes a password', async () => {
  const inbox = authFixture();
  for (const mode of ['current','membership','account']) {
    const temporary = authFixture(mode === 'account' ? 'different' : account.id);
    if (mode === 'membership') temporary.revoke();
    if (mode === 'current') temporary.client.auth.signInWithPassword = async () => ({ error: { code:'invalid_credentials' } });
    await assert.rejects(changeOperatorPassword(inbox.client,'previous','new-fixture',()=>temporary.client));
    assert.deepEqual(temporary.updates,[]);
  }
});

test('email proof and current membership required for each reset, including at save time', async () => {
  const temp = authFixture();
  await assert.rejects(openOperatorRecovery({},()=>temp.client), {code:'expired'});
  const recovery = await openOperatorRecovery({tokenHash:'example'},()=>temp.client);
  await assert.rejects(finishOperatorRecovery(recovery,'1234'), {code:'weak_password'});
  await finishOperatorRecovery(recovery,'new-fixture');
  temp.revoke();
  await assert.rejects(finishOperatorRecovery(recovery,'blocked-fixture'), {code:'no_operator'});
  assert.deepEqual(temp.updates,[{password:'new-fixture'}]);
});
