import { createClient } from '@supabase/supabase-js';
import { OPERATOR_PASSWORD_PATH } from '../lib/operatorRecoveryLink.js';

export const MIN_PASSWORD_LENGTH = 6;
const failure = code => Object.assign(new Error(code), { code });

export function passwordIssue(password, confirm, current) {
  if (password.trim().length < MIN_PASSWORD_LENGTH) return '새 비밀번호를 6자 이상 입력해 주세요.';
  if (password !== confirm) return '새 비밀번호가 서로 일치하지 않습니다.';
  if (current && current === password) return '현재 비밀번호와 다른 비밀번호를 입력해 주세요.';
  return '';
}

export function operatorPasswordError(error) {
  switch (error?.code) {
    case 'weak_password':
      return '더 긴 비밀번호에 영문, 숫자, 특수문자를 조합해 주세요.';
    case 'same_password':
      return '현재 비밀번호와 다른 비밀번호를 입력해 주세요.';
    case 'invalid_credentials':
    case 'current_password_invalid':
      return '현재 비밀번호를 확인해 주세요.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return '요청이 많습니다. 잠시 후 다시 시도해 주세요.';
    case 'no_operator':
      return '통합관리 관리자 계정으로만 변경할 수 있습니다.';
    case 'expired':
    case 'otp_expired':
    case 'session_not_found':
    case 'reauthentication_needed':
      return '인증이 만료되었거나 링크가 유효하지 않습니다. 재설정 메일을 다시 요청해 주세요.';
    case 'email_address_not_authorized':
    case 'unexpected_failure':
      return '재설정 메일을 보내지 못했습니다. 관리자 이메일과 발송 설정을 확인해 주세요.';
    default:
      return error?.status === 429 ? '잠시 후 다시 요청해 주세요.' : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
}

// Independent from both the regular shopping session and the tab's inbox session.
export function temporaryOperatorClient() {
  return createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: {
      storageKey: 'dk_operator_recovery', persistSession: false, autoRefreshToken: false,
      detectSessionInUrl: false, flowType: 'implicit'
    }
  });
}

export async function sendOperatorReset(email, origin, client = temporaryOperatorClient()) {
  const redirectTo = new URL(OPERATOR_PASSWORD_PATH, origin).href;
  const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
  if (error) throw error;
}

export async function releaseTemporary(client) {
  if (client) {
    try { await client.auth.signOut({ scope: 'local' }); }
    catch { /* Temporary credentials have no persistent storage. */ }
  }
}

async function verifiedUser(client, expectedId) {
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user?.id || !data.user.email) throw failure('expired');
  if (expectedId && data.user.id !== expectedId) throw failure('no_operator');
  const check = await client.rpc('dk_has_inquiry_access');
  if (check.error) throw check.error;
  if (check.data !== true) throw failure('no_operator');
  return data.user;
}

export async function openOperatorRecovery(link, makeClient = temporaryOperatorClient) {
  if (!link || link.invalid || !(link.tokenHash || (link.access && link.refresh))) throw failure('expired');
  const client = makeClient();
  try {
    const result = link.tokenHash
      ? await client.auth.verifyOtp({ type: 'recovery', token_hash: link.tokenHash })
      : await client.auth.setSession({ access_token: link.access, refresh_token: link.refresh });
    if (result.error || !result.data?.session?.user?.id) throw failure('expired');
    const user = await verifiedUser(client, result.data.session.user.id);
    return { client, id: user.id, email: user.email };
  } catch (error) {
    await releaseTemporary(client);
    throw error;
  }
}

async function savePassword(client, id, password, current) {
  if (password.trim().length < MIN_PASSWORD_LENGTH) throw failure('weak_password');
  await verifiedUser(client, id);
  const attrs = current ? { password, current_password: current } : { password };
  const { data, error } = await client.auth.updateUser(attrs);
  if (error) throw error;
  if (!data?.user || data.user.id !== id) throw failure('expired');
}

export async function finishOperatorRecovery(recovery, password) {
  if (!recovery?.client || !recovery.id) throw failure('expired');
  await savePassword(recovery.client, recovery.id, password);
}

// Reauthenticate against the server even if the project's current-password
// enforcement is optional. Never accept a user-supplied account identifier.
export async function changeOperatorPassword(operator, current, password, makeClient = temporaryOperatorClient) {
  if (!current) throw failure('invalid_credentials');
  if (password.trim().length < MIN_PASSWORD_LENGTH) throw failure('weak_password');
  if (current === password) throw failure('same_password');
  const account = await verifiedUser(operator);
  const temporary = makeClient();
  try {
    const { data, error } = await temporary.auth.signInWithPassword({ email: account.email, password: current });
    if (error) throw error;
    if (data?.user?.id !== account.id || !data.session) throw failure('no_operator');
    await savePassword(temporary, account.id, password, current);
  } finally {
    await releaseTemporary(temporary);
  }
}
