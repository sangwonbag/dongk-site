import { createClient } from '@supabase/supabase-js';

export function temporaryClient(storageKey) {
  return createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: {
      storageKey, persistSession: false, autoRefreshToken: false,
      detectSessionInUrl: false, flowType: 'implicit'
    }
  });
}

export async function releaseTemporary(client) {
  if (!client) return;
  try { await client.auth.signOut({ scope: 'local' }); }
  catch { /* Only an in-memory client. Never sign out the storefront. */ }
}

const expired = () => Object.assign(new Error('expired'), { code: 'expired' });

export function isExpired(recovery) {
  return !recovery?.id || !recovery.client ||
    !Number.isFinite(recovery.expiresAt) || !(recovery.expiresAt * 1000 > Date.now());
}

export async function openRecovery(link, makeClient, verifyUser) {
  if (!link || link.invalid || !(link.tokenHash || (link.access && link.refresh))) throw expired();
  const client = makeClient();
  try {
    let result;
    let tokenUserId;
    if (link.tokenHash) {
      result = await client.auth.verifyOtp({ type: 'recovery', token_hash: link.tokenHash });
    } else {
      // setSession alone can refresh expired access tokens. Verify the original first.
      const proof = await client.auth.getUser(link.access);
      tokenUserId = proof.data?.user?.id;
      if (proof.error || !tokenUserId) throw expired();
      result = await client.auth.setSession({ access_token: link.access, refresh_token: link.refresh });
    }
    const session = result.data?.session;
    const id = session?.user?.id;
    if (result.error || !id || (tokenUserId && tokenUserId !== id)) throw expired();
    // Expiry can pass while getUser is in flight; never adopt a refreshed link.
    if (!link.tokenHash && session.access_token !== link.access) throw expired();
    const recovery = { client, id, expiresAt: session.expires_at };
    if (isExpired(recovery)) throw expired();
    const user = await verifyUser(client, id);
    if (!user?.email || user.id !== id || isExpired(recovery)) throw expired();
    return { ...recovery, email: user.email };
  } catch (error) {
    await releaseTemporary(client);
    throw error;
  }
}

export async function verifiedCustomer(client, expectedId) {
  const { data, error } = await client.auth.getUser();
  const user = data?.user;
  if (error || !expectedId || user?.id !== expectedId || !user.email) throw expired();
  return user;
}

export function openCustomerRecovery(link, makeClient = () => temporaryClient('dk_customer_recovery')) {
  return openRecovery(link, makeClient, verifiedCustomer);
}
