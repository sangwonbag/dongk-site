-- Send only a short-lived wake-up signature via pg_net. No RPC credential or customer data in the HTTP queue.
create or replace function dk_notifications.dispatch_admin_email_notifications()
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_secret text;
  v_request_id bigint;
  v_timestamp text;
begin
  if not exists (
    select 1 from dk_notifications.admin_email_outbox
    where (status = 'pending' and next_attempt_at <= now())
       or (status = 'processing' and lease_expires_at <= now())
  ) then
    return null;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'dk_admin_email_webhook_secret';

  if v_secret is null or length(v_secret) < 32 then
    update dk_notifications.dispatch_state
      set last_attempt_at = now(), last_error = 'webhook_secret_not_configured'
      where singleton;
    return null;
  end if;

  v_timestamp := floor(extract(epoch from clock_timestamp()))::bigint::text;
  select net.http_post(
    url := 'https://dkfloor.co.kr/api/process-admin-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-DK-Email-Signature', v_timestamp || '.' || encode(extensions.hmac('dk-admin-mail:' || v_timestamp, v_secret, 'sha256'), 'hex')
    ),
    body := '{"source":"database_outbox"}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_request_id;

  update dk_notifications.dispatch_state
    set last_attempt_at = now(), last_request_id = v_request_id, last_error = null
    where singleton;
  return v_request_id;
exception when others then
  -- Never include SQLERRM here: provider arguments might include a secret.
  update dk_notifications.dispatch_state
    set last_attempt_at = now(), last_error = 'dispatch_failed:' || sqlstate
    where singleton;
  return null;
end;
$function$;

revoke all on function dk_notifications.dispatch_admin_email_notifications() from public, anon, authenticated;
