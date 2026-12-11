-- Run with a Supabase SQL test owner after restrict_inquiry_access.
-- No customer data is returned. Roll back the test submissions and queued events.
begin;
set local statement_timeout = '10s';
do $fixtures$
begin
  perform set_config('test.chat_id', gen_random_uuid()::text, true);
  perform set_config('test.estimate_id', gen_random_uuid()::text, true);
end
$fixtures$;

set local role anon;
do $chat$
begin
  insert into public.inquiries (id, name, customer_name, phone, address, area, inquiry_type, message, status, is_read)
    values (current_setting('test.chat_id')::uuid, 'QA', 'QA', '000-0000-0000', null, null,
            '상담문의', 'rollback', 'new', false);
  if has_any_column_privilege(current_user, 'public.inquiries', 'SELECT,UPDATE')
     or has_table_privilege(current_user, 'public.inquiries', 'DELETE,TRUNCATE')
     or has_column_privilege(current_user, 'public.inquiries', 'admin_memo', 'INSERT')
     or has_function_privilege(current_user, 'public.dk_has_inquiry_access()', 'EXECUTE') then
    raise exception 'Anonymous privileges are too broad';
  end if;
  begin
    insert into public.inquiries (name,status,is_read) values ('QA','done',true);
    raise exception 'Untrusted insert could set a processed state';
  exception when insufficient_privilege then null; end;
end
$chat$;
reset role;

set local role authenticated;
do $buyer$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'role','authenticated','sub',gen_random_uuid(),'session_id',gen_random_uuid()
  )::text, true);
  insert into public.inquiries (id, name, customer_name, phone, email, address, area, inquiry_type, message,
                               request_details, status, is_read)
    values (current_setting('test.estimate_id')::uuid, 'QA', 'QA', '000-0000-0000', null, 'QA', '1평',
            '견적문의', 'rollback', '{"selected_items":[]}', 'new', false);
  if public.dk_has_inquiry_access() is not false or exists (select from public.inquiries)
     or has_table_privilege(current_user, 'public.inquiries', 'DELETE,TRUNCATE')
     or has_column_privilege(current_user, 'public.inquiries', 'admin_memo', 'INSERT') then
    raise exception 'Unverified account has inbox privileges';
  end if;
  update public.inquiries set status='checking',admin_memo='QA'
    where id = current_setting('test.estimate_id')::uuid;
  if found then raise exception 'Unverified account could change a request'; end if;
  begin
    perform public.dk_list_inquiry_quotes();
    raise exception 'Quotes were visible to an unverified account';
  exception when insufficient_privilege then null; end;
end
$buyer$;
reset role;

do $verify$
begin
  if (select count(*) from public.inquiries where id in
        (current_setting('test.chat_id')::uuid, current_setting('test.estimate_id')::uuid)
        and status='new' and is_read=false and admin_memo is null) <> 2 then
    raise exception 'Check submission paths';
  end if;
  if (select count(*) from dk_notifications.admin_email_outbox where kind='inquiry'
      and source_id in (current_setting('test.chat_id')::uuid, current_setting('test.estimate_id')::uuid)) <> 2 then
    raise exception 'Expected one admin notification per submission';
  end if;
end
$verify$;

select 'PASS' as inquiry_access;
rollback;
