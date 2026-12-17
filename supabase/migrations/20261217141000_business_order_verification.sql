begin;

create schema if not exists dk_business_verification;
revoke all on schema dk_business_verification from public, anon, authenticated;

create table dk_business_verification.settings (
  singleton boolean primary key default true check (singleton),
  mode text not null check (mode in ('disabled','upload','review'))
);
insert into dk_business_verification.settings(mode) values ('disabled');

-- Only database operators may grant this authority. Never infer it from public profiles.
create table dk_business_verification.reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table dk_business_verification.submissions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  object_name text not null unique,
  status text not null check (status in ('submitted','approved','rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create table dk_business_verification.reviewed_files (
  object_name text primary key,
  reviewed_at timestamptz not null default now()
);
create table dk_business_verification.upload_slots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  object_name text not null unique
);
revoke all on all tables in schema dk_business_verification from public, anon, authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('business-certificates', 'business-certificates', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png']);

create function public.dk_business_is_reviewer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from dk_business_verification.reviewers r where r.user_id = auth.uid());
$$;

create function public.dk_business_may_upload(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true'
    and exists (select 1 from dk_business_verification.upload_slots
                where user_id = auth.uid() and object_name = p_name)
    and exists (select 1 from dk_business_verification.settings where mode <> 'disabled')
    and not exists (
      select 1 from dk_business_verification.submissions
      where user_id = auth.uid() and status in ('submitted','approved')
    );
$$;

create function public.dk_business_may_read_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.dk_business_is_reviewer() and exists (
    select 1 from dk_business_verification.submissions where object_name = p_name and status = 'submitted'
  );
$$;

create function public.dk_business_may_delete_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.dk_business_is_reviewer() and exists (
    select 1 from dk_business_verification.reviewed_files where object_name = p_name
  );
$$;

create policy dk_business_storage_upload on storage.objects for insert to authenticated
with check (bucket_id = 'business-certificates' and public.dk_business_may_upload(name));
create policy dk_business_storage_read on storage.objects for select to authenticated
using (bucket_id = 'business-certificates' and
       (public.dk_business_may_read_document(name) or public.dk_business_may_delete_document(name)));
create policy dk_business_storage_review_cleanup on storage.objects for delete to authenticated
using (bucket_id = 'business-certificates' and public.dk_business_may_delete_document(name));
-- Restrictive companions prevent unrelated broad Storage policies from exposing or overwriting files.
create policy dk_business_storage_select_limit on storage.objects as restrictive for select to anon, authenticated
using (case when bucket_id <> 'business-certificates' then true
            when auth.uid() is null then false else
              public.dk_business_may_read_document(name) or public.dk_business_may_delete_document(name) end);
create policy dk_business_storage_insert_limit on storage.objects as restrictive for insert to anon, authenticated
with check (case when bucket_id <> 'business-certificates' then true
                 when auth.uid() is null then false else public.dk_business_may_upload(name) end);
create policy dk_business_storage_update_limit on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'business-certificates') with check (bucket_id <> 'business-certificates');
create policy dk_business_storage_delete_limit on storage.objects as restrictive for delete to anon, authenticated
using (case when bucket_id <> 'business-certificates' then true
            when auth.uid() is null then false else public.dk_business_may_delete_document(name) end);

create function public.dk_business_order_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mode', coalesce((select mode from dk_business_verification.settings), 'review'),
    'status', coalesce((select status from dk_business_verification.submissions where user_id = auth.uid()), 'none'),
    'mayReview', public.dk_business_is_reviewer());
$$;

create function public.dk_business_begin_upload() returns text
language plpgsql security definer set search_path = '' as $$
declare upload_name text;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true'
     or not exists (select 1 from dk_business_verification.settings where mode <> 'disabled')
     or exists (select 1 from dk_business_verification.submissions
                 where user_id = auth.uid() and status in ('submitted', 'approved')) then
    raise exception '지금은 사업자등록증을 제출할 수 없습니다.' using errcode = '42501';
  end if;
  insert into dk_business_verification.upload_slots(user_id, object_name)
  values (auth.uid(), auth.uid()::text || '/' || gen_random_uuid()::text)
  on conflict (user_id) do update set object_name = dk_business_verification.upload_slots.object_name
  returning object_name into upload_name;
  return upload_name;
end;
$$;

create function public.dk_business_submit(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.dk_business_may_upload(p_name)
     or not exists (
      select 1 from storage.objects where bucket_id = 'business-certificates' and name = p_name
    ) then
    raise exception '사업자등록증을 제출할 수 없습니다.' using errcode = '42501';
  end if;
  insert into dk_business_verification.submissions(user_id, object_name, status)
  values (auth.uid(), p_name, 'submitted')
  on conflict (user_id) do update set object_name = excluded.object_name,
    submitted_at = now(), status = 'submitted', reviewed_at = null
    where dk_business_verification.submissions.status = 'rejected';
  if not found then
    raise exception '이미 제출된 사업자등록증이 있습니다.' using errcode = '42501';
  end if;
  delete from dk_business_verification.upload_slots where user_id = auth.uid() and object_name = p_name;
end;
$$;

create function public.dk_business_pending() returns table(user_id uuid, account_email text, object_name text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dk_business_is_reviewer() then raise exception '권한이 없습니다.' using errcode = '42501'; end if;
  return query select s.user_id, u.email::text, s.object_name, s.submitted_at
    from dk_business_verification.submissions s join auth.users u on u.id = s.user_id
    where s.status = 'submitted' order by s.submitted_at limit 100;
end;
$$;

create function public.dk_business_review(p_user_id uuid, p_object_name text, p_approved boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.dk_business_is_reviewer() then raise exception '권한이 없습니다.' using errcode = '42501'; end if;
  if p_approved is null then raise exception '처리 결과를 선택해 주세요.' using errcode = '22004'; end if;
  update dk_business_verification.submissions
  set status = case when p_approved then 'approved' else 'rejected' end, reviewed_at = now()
  where user_id = p_user_id and object_name = p_object_name and status = 'submitted';
  if not found then raise exception '이미 처리됐거나 다시 제출된 신청입니다.' using errcode = 'P0001'; end if;
  insert into dk_business_verification.reviewed_files(object_name) values(p_object_name);
end;
$$;

create function public.dk_business_reviewed_files() returns table(object_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dk_business_is_reviewer() then raise exception '권한이 없습니다.' using errcode = '42501'; end if;
  return query select f.object_name from dk_business_verification.reviewed_files f
    join storage.objects o on o.bucket_id = 'business-certificates' and o.name = f.object_name
    order by f.reviewed_at limit 100;
end;
$$;

create function dk_business_verification.guard_new_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  requirement text;
  verification text;
begin
  -- Only trusted integrations/DB may insert outside the storefront rules.
  if current_setting('role', true) not in ('anon','authenticated') then return new; end if;
  select mode into requirement from dk_business_verification.settings;
  if requirement = 'disabled' then return new; end if;
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' or new.user_id is distinct from auth.uid() then
    raise exception '사업자등록증 제출이 확인된 로그인 계정으로 주문해 주세요.' using errcode = '42501';
  end if;
  select status into verification from dk_business_verification.submissions where user_id = auth.uid();
  if verification = 'approved' or (requirement = 'upload' and verification = 'submitted') then return new; end if;
  raise exception '사업자등록증 제출 또는 관리자 확인을 완료한 후 주문해 주세요.' using errcode = '42501';
end;
$$;

create trigger dk_business_guard_new_order before insert on public.orders
for each row execute function dk_business_verification.guard_new_order();

revoke all on function public.dk_business_is_reviewer(), public.dk_business_may_upload(text),
  public.dk_business_may_read_document(text), public.dk_business_may_delete_document(text), public.dk_business_order_status(), public.dk_business_begin_upload(), public.dk_business_submit(text),
  public.dk_business_pending(), public.dk_business_review(uuid,text,boolean), public.dk_business_reviewed_files() from public, anon, authenticated;
grant execute on function public.dk_business_may_upload(text), public.dk_business_may_read_document(text), public.dk_business_may_delete_document(text),
  public.dk_business_order_status(), public.dk_business_begin_upload(), public.dk_business_submit(text), public.dk_business_pending(),
  public.dk_business_review(uuid,text,boolean), public.dk_business_reviewed_files() to authenticated;

-- ANON does not get access to the protected bucket. The CASE only invokes
-- authenticated-only functions for a non-anonymous session.
revoke all on function dk_business_verification.guard_new_order() from public, anon, authenticated;
commit;
