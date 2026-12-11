-- Admin-only durable notifications for NEW enquiries and material orders.
-- No historical backfill. Secrets are provisioned separately in Supabase Vault.
-- The Vercel worker uses its existing public API key plus a dedicated shared secret.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
-- The asynchronous request queue contains the private webhook header.
revoke all on table net.http_request_queue, net._http_response from public, anon, authenticated;

create schema if not exists dk_notifications;
revoke all on schema dk_notifications from public, anon, authenticated;

create table if not exists dk_notifications.admin_email_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('inquiry', 'order')),
  source_id uuid not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0 check (attempts between 0 and 8),
  next_attempt_at timestamptz not null default now(),
  lease_token uuid,
  lease_expires_at timestamptz,
  payload jsonb,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (kind, source_id)
);
alter table dk_notifications.admin_email_outbox enable row level security;
revoke all on dk_notifications.admin_email_outbox from public, anon, authenticated;
create index if not exists admin_email_outbox_pending_idx
  on dk_notifications.admin_email_outbox (next_attempt_at, created_at)
  where status = 'pending';
create index if not exists admin_email_outbox_lease_idx
  on dk_notifications.admin_email_outbox (lease_expires_at)
  where status = 'processing';

create table if not exists dk_notifications.dispatch_state (
  singleton boolean primary key default true check (singleton),
  started_at timestamptz not null default now(),
  last_attempt_at timestamptz,
  last_request_id bigint,
  last_error text
);
alter table dk_notifications.dispatch_state enable row level security;
revoke all on dk_notifications.dispatch_state from public, anon, authenticated;
insert into dk_notifications.dispatch_state (singleton)
values (true) on conflict (singleton) do nothing;

-- Not exposed through PostgREST: authenticate all worker access before reading data.
create or replace function dk_notifications.assert_worker_secret(p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_expected text;
begin
  select decrypted_secret into v_expected
  from vault.decrypted_secrets
  where name = 'dk_admin_email_webhook_secret';

  if p_secret is null or length(p_secret) < 32
     or v_expected is null or length(v_expected) < 32
     or extensions.digest(p_secret, 'sha256')
        is distinct from extensions.digest(v_expected, 'sha256') then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
end;
$function$;

-- net.http_post only schedules async work; HTTP begins after the source transaction commits.
-- A network/configuration failure must leave the durable job queued and must not reject an order.
create or replace function dk_notifications.dispatch_admin_email_notifications()
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_secret text;
  v_request_id bigint;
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

  select net.http_post(
    url := 'https://dkfloor.co.kr/api/process-admin-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-DK-Email-Secret', v_secret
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

create or replace function dk_notifications.enqueue_admin_email_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_job_id uuid;
begin
  if tg_table_schema = 'public' and tg_table_name = 'inquiries' then
    insert into dk_notifications.admin_email_outbox (kind, source_id)
    values ('inquiry', new.id)
    on conflict (kind, source_id) do nothing
    returning id into v_job_id;
  elsif tg_table_schema = 'public' and tg_table_name = 'order_items' then
    -- Send once per new order, only after an actual item has been saved.
    -- If historical orders later receive an item edit, do not replay old sale alerts.
    insert into dk_notifications.admin_email_outbox (kind, source_id)
    select 'order', o.id
    from public.orders o
    cross join dk_notifications.dispatch_state s
    where o.id = new.order_id and s.singleton
      and o.created_at >= s.started_at
      and lower(coalesce(o.status, '')) not in ('cancelled', 'canceled')
    on conflict (kind, source_id) do nothing
    returning id into v_job_id;
  end if;

  if v_job_id is not null then
    perform dk_notifications.dispatch_admin_email_notifications();
  end if;
  return new;
end;
$function$;

drop trigger if exists dk_admin_email_inquiry_insert on public.inquiries;
create trigger dk_admin_email_inquiry_insert
  after insert on public.inquiries
  for each row execute function dk_notifications.enqueue_admin_email_notification();

drop trigger if exists dk_admin_email_order_item_insert on public.order_items;
create trigger dk_admin_email_order_item_insert
  after insert on public.order_items
  for each row execute function dk_notifications.enqueue_admin_email_notification();

-- Restricted public RPC entry point for the Vercel worker.
-- SKIP LOCKED + a new token per lease prevent concurrent workers from claiming the same job.
-- Payload is frozen on first claim so provider idempotency keys remain stable on retries.
create or replace function public.claim_admin_email_notifications(
  p_secret text,
  p_limit integer default 5
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_job dk_notifications.admin_email_outbox%rowtype;
  v_payload jsonb;
  v_lease uuid;
  v_result jsonb := '[]'::jsonb;
  v_limit integer := least(greatest(coalesce(p_limit, 5), 1), 20);
  v_skip_reason text;
begin
  perform dk_notifications.assert_worker_secret(p_secret);

  update dk_notifications.admin_email_outbox
  set status = 'failed', lease_token = null, lease_expires_at = null,
      last_error = coalesce(last_error, 'worker_lease_expired_after_max_attempts'),
      updated_at = now()
  where status = 'processing' and lease_expires_at <= now() and attempts >= 8;

  for v_job in
    select q.*
    from dk_notifications.admin_email_outbox q
    where q.attempts < 8
      and ((q.status = 'pending' and q.next_attempt_at <= now())
        or (q.status = 'processing' and q.lease_expires_at <= now()))
    order by q.created_at, q.id
    limit v_limit
    for update skip locked
  loop
    v_payload := v_job.payload;
    v_skip_reason := null;

    if v_job.kind = 'inquiry' then
      if not exists (
        select 1 from public.inquiries i where i.id = v_job.source_id
          and lower(coalesce(i.status, '')) not in ('cancelled', 'canceled')
      ) then
        v_skip_reason := 'source_deleted_or_cancelled';
      elsif v_payload is null then
        select jsonb_build_object(
          'id', i.id,
          'customer_name', coalesce(nullif(i.customer_name, ''), i.name),
          'name', i.name, 'phone', i.phone, 'email', i.email,
          'address', i.address, 'area', i.area,
          'inquiry_type', i.inquiry_type, 'message', i.message,
          'created_at', i.created_at
        ) into v_payload
        from public.inquiries i where i.id = v_job.source_id;
      end if;
    elsif v_job.kind = 'order' then
      if not exists (
        select 1 from public.orders o where o.id = v_job.source_id
          and lower(coalesce(o.status, '')) not in ('cancelled', 'canceled')
      ) then
        v_skip_reason := 'source_deleted_or_cancelled';
      elsif not exists (
        select 1 from public.order_items oi where oi.order_id = v_job.source_id
      ) then
        v_skip_reason := 'order_has_no_items';
      elsif v_payload is null then
        select jsonb_build_object(
          'id', o.id, 'order_no', coalesce(nullif(o.order_no, ''), o.order_number),
          'customer_name', o.customer_name, 'company_name', o.company_name,
          'customer_email', o.customer_email,
          'phone', coalesce(nullif(o.phone, ''), o.customer_phone),
          'address', coalesce(nullif(o.address, ''), o.customer_address),
          'address_detail', o.address_detail, 'memo', o.memo,
          'total_amount', o.total_amount, 'payment_method', o.payment_method,
          'payment_status', o.payment_status, 'status', o.status,
          'created_at', o.created_at,
          'delivery_request_date', coalesce(o.delivery_request_date, o.preferred_delivery_date),
          'items', (
            select coalesce(jsonb_agg(jsonb_build_object(
              'product_name', oi.product_name, 'product_code', oi.product_code,
              'category', oi.category, 'brand', oi.brand,
              'spec', coalesce(nullif(oi.spec, ''), oi.specification),
              'option_name', oi.option_name, 'unit', oi.unit,
              'quantity', oi.quantity, 'unit_price', oi.unit_price,
              'amount', oi.amount
            ) order by oi.created_at, oi.id), '[]'::jsonb)
            from public.order_items oi where oi.order_id = o.id
          )
        ) into v_payload
        from public.orders o where o.id = v_job.source_id;
      end if;
    end if;

    if v_skip_reason is not null or v_payload is null then
      update dk_notifications.admin_email_outbox
      set status = 'skipped', payload = null, last_error = coalesce(v_skip_reason, 'source_missing'),
          lease_token = null, lease_expires_at = null, updated_at = now()
      where id = v_job.id;
      continue;
    end if;

    v_lease := gen_random_uuid();
    update dk_notifications.admin_email_outbox
    set status = 'processing', attempts = attempts + 1,
        lease_token = v_lease, lease_expires_at = now() + interval '2 minutes',
        payload = v_payload, updated_at = now()
    where id = v_job.id;

    v_result := v_result || jsonb_build_array(jsonb_build_object(
      'id', v_job.id, 'kind', v_job.kind, 'source_id', v_job.source_id,
      'lease_token', v_lease, 'attempts', v_job.attempts + 1,
      'payload', v_payload
    ));
  end loop;
  return v_result;
end;
$function$;

create or replace function public.complete_admin_email_notification(
  p_secret text,
  p_id uuid,
  p_lease_token uuid,
  p_provider_message_id text default null,
  p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_job dk_notifications.admin_email_outbox%rowtype;
  v_error text := nullif(left(btrim(coalesce(p_error, '')), 1000), '');
  v_message_id text := nullif(left(btrim(coalesce(p_provider_message_id, '')), 255), '');
  v_status text;
begin
  perform dk_notifications.assert_worker_secret(p_secret);

  select * into v_job
  from dk_notifications.admin_email_outbox
  where id = p_id and status = 'processing' and lease_token = p_lease_token
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'lease_not_current');
  end if;

  if v_error is null and v_message_id is null then
    raise exception 'Provider message ID required for successful completion'
      using errcode = '22023';
  end if;

  if v_error is null then
    v_status := 'sent';
    update dk_notifications.admin_email_outbox
    set status = v_status, provider_message_id = v_message_id, payload = null,
        sent_at = now(), last_error = null,
        lease_token = null, lease_expires_at = null, updated_at = now()
    where id = v_job.id;
  else
    v_status := case when v_job.attempts >= 8 then 'failed' else 'pending' end;
    update dk_notifications.admin_email_outbox
    set status = v_status, last_error = v_error,
        next_attempt_at = now() + make_interval(
          secs => least(3600.0, 60.0 * power(2.0, greatest(v_job.attempts - 1, 0)))
        ),
        lease_token = null, lease_expires_at = null, updated_at = now()
    where id = v_job.id;
  end if;
  return jsonb_build_object('ok', true, 'id', v_job.id, 'status', v_status);
end;
$function$;

-- Explicit grants only on the two authenticated-by-secret RPC entry points.
-- There is no publicly readable queue, secret, arbitrary query, recipient, or payload RPC.
revoke all on all tables in schema dk_notifications from public, anon, authenticated;
revoke all on all functions in schema dk_notifications from public, anon, authenticated;
revoke all on function public.claim_admin_email_notifications(text, integer) from public, anon, authenticated;
revoke all on function public.complete_admin_email_notification(text, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.claim_admin_email_notifications(text, integer) to anon, authenticated;
grant execute on function public.complete_admin_email_notification(text, uuid, uuid, text, text) to anon, authenticated;

comment on table dk_notifications.admin_email_outbox is
  'Private admin notification queue. New records only; sent/failed/skipped status retained for operational verification.';
comment on function public.claim_admin_email_notifications(text, integer) is
  'Server worker only: requires the dedicated Vault secret before reading any customer payload.';
comment on function public.complete_admin_email_notification(text, uuid, uuid, text, text) is
  'Server worker only: shared secret plus current job lease token required.';

-- Minute schedule retries only when pending/expired jobs actually exist.
select cron.schedule(
  'dk-admin-email-retry',
  '* * * * *',
  $cron$select dk_notifications.dispatch_admin_email_notifications();$cron$
);
