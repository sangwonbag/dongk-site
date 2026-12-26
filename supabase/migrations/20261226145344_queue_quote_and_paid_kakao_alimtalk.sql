-- Only collect new events after activation. No historical insert or paid-order scan.
-- Reuse the private dk_notifications schema, pg_net and pg_cron of the email worker.
create table dk_notifications.alimtalk_settings (
  singleton boolean primary key default true check (singleton),
  enabled_since timestamptz,
  admin_phones text[] not null default '{}',
  project_url text,
  tag_key bytea not null default extensions.gen_random_bytes(32),
  token_hash bytea,
  dispatched_at timestamptz,
  check (enabled_since is null or (
    cardinality(admin_phones) between 1 and 10 and array_ndims(admin_phones) = 1
    and array_position(admin_phones, null) is null
    and array_to_string(admin_phones, ',') ~ '^010[0-9]{8}(,010[0-9]{8})*$'
    and project_url is not null and project_url ~ '^https://[a-z0-9]{20}\.supabase\.co$'
  ))
);
insert into dk_notifications.alimtalk_settings default values;

-- Do not copy free-form text, names, addresses, phone numbers or API keys into queue rows.
create table dk_notifications.alimtalk_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quote','paid')),
  source_id uuid not null,
  audience text not null check (audience in ('customer','admin')),
  recipient_tag bytea not null,
  status text not null default 'pending' check (status in
    ('pending','sending','accepted','unknown','rejected','skipped')),
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  next_at timestamptz not null default now(),
  started_at timestamptz,
  lease uuid,
  provider_id text,
  result_code text,
  unique (kind,source_id,audience,recipient_tag)
);
create index dk_alimtalk_ready on dk_notifications.alimtalk_outbox(next_at) where status='pending';
create index dk_alimtalk_recent on dk_notifications.alimtalk_outbox(created_at) where kind='quote';
alter table dk_notifications.alimtalk_outbox enable row level security;
alter table dk_notifications.alimtalk_settings enable row level security;
revoke all on dk_notifications.alimtalk_settings, dk_notifications.alimtalk_outbox
  from public, anon, authenticated, service_role;

-- Resolve the destination again at claim time. A cancelled order, changed phone
-- or removed operator cannot inherit a pending notification.
create function dk_notifications.alimtalk_targets(p_kind text, p_id uuid)
returns table(audience text, mobile text, recipient_tag bytea, order_no text, amount numeric)
language sql stable set search_path = '' as $$
  with src as (
    select i.phone as phone, null::text as ref, null::numeric as total
    from public.inquiries i
    where p_kind='quote' and i.id=p_id and i.inquiry_type='견적문의'
      and i.status not in ('cancelled','failed')
    union all
    select coalesce(nullif(btrim(o.phone),''),o.customer_phone),
      coalesce(nullif(o.order_no,''),o.order_number), o.total_amount
    from public.orders o
    where p_kind='paid' and o.id=p_id and o.payment_status='paid'
      and o.status <> 'cancelled' and o.total_amount > 0
  ), candidates as (
    select s.ref, s.total, cfg.tag_key, t.role_name, t.recipient
    from src s cross join dk_notifications.alimtalk_settings cfg
    cross join lateral (
      select 'customer' as role_name,
        regexp_replace(regexp_replace(s.phone,'[ ()-]','','g'),'^\+8210','010') as recipient
      union all
      select 'admin', unnest(cfg.admin_phones)
    ) t
    where cfg.enabled_since <= now()
  )
  select distinct role_name, recipient,
    extensions.hmac(convert_to(recipient,'UTF8'),tag_key,'sha256'),ref,total
  from candidates where recipient ~ '^010[0-9]{8}$'
$$;

-- A single-use token authorizes one batch. Neither the net queue nor the HTTP
-- request contains a customer payload, a service-role key or a SOLAPI secret.
create function dk_notifications.dispatch_alimtalk()
returns void language plpgsql security definer set search_path = '' as $$
declare
  cfg dk_notifications.alimtalk_settings%rowtype;
  token text;
begin
  select * into cfg from dk_notifications.alimtalk_settings where singleton for update;
  update dk_notifications.alimtalk_outbox set status='unknown',lease=null,result_code='WORKER_TIMEOUT'
    where status='sending' and started_at < now() - interval '3 minutes';
  update dk_notifications.alimtalk_outbox set status='skipped',result_code='DISABLED_OR_EXPIRED'
    where status='pending' and (cfg.enabled_since is null or created_at < cfg.enabled_since
      or created_at < now() - interval '30 minutes');
  if cfg.enabled_since is null or cfg.enabled_since > now()
     or (cfg.token_hash is not null and cfg.dispatched_at > now() - interval '45 seconds')
     or not exists (select 1 from dk_notifications.alimtalk_outbox
                    where status='pending' and next_at <= now()) then return; end if;
  token := encode(extensions.gen_random_bytes(32),'hex');
  update dk_notifications.alimtalk_settings set token_hash=sha256(convert_to(token,'UTF8')),
    dispatched_at=clock_timestamp() where singleton;
  perform net.http_post(url := cfg.project_url || '/functions/v1/dk-alimtalk',
    headers := jsonb_build_object('Content-Type','application/json','x-dk-alimtalk-token',token),
    body := '{}'::jsonb, timeout_milliseconds := 40000);
end;
$$;

create function dk_notifications.enqueue_alimtalk()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  event_kind text := tg_argv[0];
  target record;
  limited boolean;
begin
  if not exists(select 1 from dk_notifications.alimtalk_settings
                where singleton and enabled_since <= now()) then return new; end if;
  if exists (select 1 from dk_notifications.alimtalk_outbox
             where kind=event_kind and source_id=new.id) then return new; end if;

  -- Anonymous quote submission is possible. Bound billable notifications without
  -- rejecting the inquiry itself or blocking the separate email and push handlers.
  if event_kind='quote' then
    perform pg_advisory_xact_lock(771052610);
    if (select count(distinct source_id) from dk_notifications.alimtalk_outbox
        where kind='quote' and created_at >= now()-interval '1 hour') >= 60 then
      raise warning 'DK quote notification hourly limit';
      return new;
    end if;
  end if;

  for target in select * from dk_notifications.alimtalk_targets(event_kind,new.id) loop
    limited := event_kind='quote' and target.audience='customer' and (
      select count(*) from dk_notifications.alimtalk_outbox
      where kind='quote' and audience='customer' and status <> 'skipped'
      and recipient_tag=target.recipient_tag and created_at >= now()-interval '15 minutes'
    ) >= 3;
    insert into dk_notifications.alimtalk_outbox
      (kind,source_id,audience,recipient_tag,status,result_code)
    values (event_kind,new.id,target.audience,target.recipient_tag,
      case when limited then 'skipped' else 'pending' end,
      case when limited then 'QUOTE_RATE_LIMIT' end)
    on conflict do nothing;
  end loop;
  begin
    perform dk_notifications.dispatch_alimtalk();
  exception when others then
    raise warning 'DK Alimtalk deferred (%)',sqlstate;
  end;
  return new;
exception when others then
  raise warning 'DK Alimtalk queue error (%)',sqlstate;
  return new;
end;
$$;

create trigger dk_alimtalk_quote after insert on public.inquiries
  for each row when (new.inquiry_type='견적문의' and new.status='new')
  execute function dk_notifications.enqueue_alimtalk('quote');
create trigger dk_alimtalk_paid after update of payment_status on public.orders
  for each row when (old.payment_status is distinct from 'paid' and new.payment_status='paid')
  execute function dk_notifications.enqueue_alimtalk('paid');
create trigger dk_alimtalk_paid_insert after insert on public.orders
  for each row when (new.payment_status='paid')
  execute function dk_notifications.enqueue_alimtalk('paid');

-- Service-role only. A valid token is consumed atomically, even for an empty batch.
create function public.dk_claim_alimtalk(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  active_since timestamptz;
  job dk_notifications.alimtalk_outbox%rowtype;
  target record;
  lease_id uuid;
  batch jsonb := '[]';
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
  update dk_notifications.alimtalk_settings set token_hash=null
    where singleton and enabled_since <= now()
      and dispatched_at > now()-interval '45 seconds'
      and token_hash=sha256(convert_to(p_token,'UTF8'))
    returning enabled_since into active_since;
  if not found then return null; end if;

  for job in select * from dk_notifications.alimtalk_outbox
    where status='pending' and next_at <= now()
      and created_at >= greatest(active_since,now()-interval '30 minutes')
    order by next_at,id limit 6 for update skip locked
  loop
    select * into target from dk_notifications.alimtalk_targets(job.kind,job.source_id) t
      where job.audience=t.audience and job.recipient_tag=t.recipient_tag;
    if not found then
      update dk_notifications.alimtalk_outbox set status='skipped',result_code='SOURCE_CHANGED'
        where id=job.id;
      continue;
    end if;
    lease_id := gen_random_uuid();
    update dk_notifications.alimtalk_outbox
      set status='sending', attempts=attempts+1, started_at=now(), lease=lease_id
      where id=job.id;
    batch := batch || jsonb_build_array(jsonb_build_object(
      'id',job.id, 'lease',lease_id, 'source_id',job.source_id, 'kind',job.kind,
      'audience',job.audience, 'mobile',target.mobile,
      'order_no',target.order_no, 'amount',target.amount));
  end loop;
  return batch;
end;
$$;

-- Do not replay uncertain sends. Only a confirmed pre-acceptance 429 can retry.
create function public.dk_complete_alimtalk(p_results jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  changed integer := 0;
begin
  if jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 6 then
    raise exception 'Invalid batch';
  end if;
  for item in select value from jsonb_array_elements(p_results) loop
    update dk_notifications.alimtalk_outbox set
      status=case
        when item->>'status'='retry' and item->>'code'='HTTP_429'
          then case when attempts < 3 then 'pending' else 'rejected' end
        when item->>'status' in ('accepted','rejected') then item->>'status'
        else 'unknown' end,
      next_at=now()+interval '1 minute' * attempts,
      result_code=case when item->>'code' ~ '^[A-Z0-9_]{1,40}$' then item->>'code' end,
      provider_id=case when item->>'messageId' ~ '^M[A-Za-z0-9_-]{1,99}$' then item->>'messageId' end,
      lease=null
    where id=(item->>'id')::uuid and lease=(item->>'lease')::uuid and status='sending';
    if found then changed := changed+1; end if;
  end loop;
  return changed;
end;
$$;

revoke all on function dk_notifications.alimtalk_targets(text,uuid),
  dk_notifications.dispatch_alimtalk(), dk_notifications.enqueue_alimtalk()
  from public,anon,authenticated,service_role;
revoke all on function public.dk_claim_alimtalk(text), public.dk_complete_alimtalk(jsonb)
  from public,anon,authenticated;
grant execute on function public.dk_claim_alimtalk(text), public.dk_complete_alimtalk(jsonb)
  to service_role;

select cron.schedule('dk-alimtalk-reconcile','* * * * *',
  $job$select dk_notifications.dispatch_alimtalk();$job$);
