begin;
create schema dk_business_verification;
revoke all on schema dk_business_verification from public, anon, authenticated;
create table dk_business_verification.settings (singleton boolean primary key default true check (singleton), enabled boolean not null default false, validator_key_sha256 bytea);
insert into dk_business_verification.settings default values;
create table dk_business_verification.submissions (
  user_id uuid primary key references auth.users(id) on delete cascade, verified_at timestamptz not null default now()
);
create table dk_business_verification.attempts (
  user_id uuid primary key references auth.users(id) on delete cascade, period_start timestamptz not null, n smallint not null
);
revoke all on all tables in schema dk_business_verification from public, anon, authenticated;
create function public.dk_business_order_status() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mode', case when (select enabled from dk_business_verification.settings) = false then 'disabled' else 'upload' end,
    'status', case when exists(select 1 from dk_business_verification.submissions where user_id = auth.uid()) then 'approved' else 'none' end);
$$;
create function public.dk_business_claim_attempt() returns text language plpgsql security definer set search_path = '' as $$
declare attempts smallint; p_user_id uuid := auth.uid();
begin
  if p_user_id is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then return 'unauthorized'; end if;
  if (select enabled from dk_business_verification.settings) is distinct from true then return 'disabled'; end if;
  if exists (select 1 from dk_business_verification.submissions where user_id = p_user_id) then return 'already'; end if;
  insert into dk_business_verification.attempts as a(user_id, period_start, n) values (p_user_id, now(), 1)
  on conflict (user_id) do update
     set period_start = case when a.period_start < now() - interval '10 minutes' then now() else a.period_start end,
         n = case when a.period_start < now() - interval '10 minutes' then 1 else least(a.n + 1, 6) end
  returning n into attempts;
  return case when attempts > 5 then 'limited' else 'allowed' end;
end;
$$;
create function public.dk_business_confirm_document(p_validator_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  verified_user uuid := auth.uid();
  expected_hash bytea;
begin
  if verified_user is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception '권한이 없습니다.' using errcode = '42501';
  end if;
  select validator_key_sha256 into expected_hash from dk_business_verification.settings where enabled;
  if expected_hash is null or length(p_validator_key) is distinct from 64
     or sha256(convert_to(p_validator_key, 'UTF8')) is distinct from expected_hash then
    raise exception '권한이 없습니다.' using errcode = '42501';
  end if;
  insert into dk_business_verification.submissions(user_id) values(verified_user) on conflict(user_id) do nothing;
  return true;
end;
$$;
create function dk_business_verification.guard_new_order() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('role', true) in ('none','service_role','postgres','supabase_admin') then return new; end if;
  if (select enabled from dk_business_verification.settings) = false then return new; end if;
  if auth.uid() is null or new.user_id is distinct from auth.uid() or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true'
     or not exists (select 1 from dk_business_verification.submissions where user_id = auth.uid()) then
    raise exception '사업자등록증 확인을 완료한 계정으로 주문해 주세요.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger dk_business_guard_new_order before insert on public.orders for each row execute function dk_business_verification.guard_new_order();
revoke all on function public.dk_business_order_status(), public.dk_business_claim_attempt(),
  public.dk_business_confirm_document(text) from public, anon, authenticated;
grant execute on function public.dk_business_order_status(), public.dk_business_claim_attempt(),
  public.dk_business_confirm_document(text) to authenticated;
revoke all on function dk_business_verification.guard_new_order() from public, anon, authenticated;
commit;
