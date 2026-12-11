-- Stage 2. Deploy the write-only estimate and chat forms before removing SELECT.
-- Preserve the service and trigger paths. No copy, deletion or update of customer records.
alter table public.inquiries enable row level security;
alter table public.inquiries alter column status set default 'new';

revoke all privileges on table public.inquiries from public, anon, authenticated;
grant insert (id, name, customer_name, phone, email, address, area, inquiry_type,
              message, request_details, status, is_read)
  on table public.inquiries to anon, authenticated;
grant select on table public.inquiries to authenticated;
grant update (status, is_read, admin_memo, updated_at, sync_status, imported_at,
              internal_customer_id, internal_estimate_id, sync_error)
  on table public.inquiries to authenticated;

alter policy "Allow public insert inquiries" on public.inquiries
  to anon, authenticated
  with check (status = 'new' and is_read is false and admin_memo is null
              and sync_status = 'new' and imported_at is null
              and internal_customer_id is null and internal_estimate_id is null
              and sync_error is null);
alter policy "Allow public insert inquiries" on public.inquiries rename to "Submit a new inquiry";

alter policy "Allow public read inquiries" on public.inquiries
  to authenticated using ((select dk_quote_private.can_manage_inquiries()));
alter policy "Allow public read inquiries" on public.inquiries rename to "Verified operators read inquiries";

alter policy "Allow public update inquiries" on public.inquiries
  to authenticated using ((select dk_quote_private.can_manage_inquiries()))
  with check ((select dk_quote_private.can_manage_inquiries()));
alter policy "Allow public update inquiries" on public.inquiries rename to "Verified operators manage inquiries";

-- Fail the transaction if legacy grants or an additional permissive policy are present.
do $check$
begin
  if has_any_column_privilege('anon', 'public.inquiries', 'select,update')
     or has_table_privilege('anon', 'public.inquiries', 'delete,truncate')
     or has_table_privilege('authenticated', 'public.inquiries', 'delete,truncate')
     or has_column_privilege('anon', 'public.inquiries', 'admin_memo', 'insert')
     or has_column_privilege('authenticated', 'public.inquiries', 'admin_memo', 'insert')
     or exists (select 1 from pg_catalog.pg_policy
                where polrelid = 'public.inquiries'::regclass and polpermissive
                  and polname not in ('Submit a new inquiry','Verified operators read inquiries',
                                      'Verified operators manage inquiries')) then
    raise exception 'Unexpected inquiry grants or RLS policies remain';
  end if;
end
$check$;
