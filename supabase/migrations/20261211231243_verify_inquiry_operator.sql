-- Stage 1. The inbox, quotes and the Realtime policy use one server-side decision.
-- No client-provided profile role, local storage flag or editable metadata is trusted.
create or replace function dk_quote_private.can_manage_inquiries()
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1
    from auth.users u
    join auth.sessions s on s.user_id = u.id
    join public.dk_ops_members m on m.user_id = u.id and m.role = 'admin'
    join dk_ops_private.authorized_emails a
      on a.workspace_id = m.workspace_id and a.role = m.role and a.email = lower(u.email)
    join public.profiles p on p.id = u.id
    where u.id = (select auth.uid())
      and s.id::text = (select auth.jwt() ->> 'session_id')
      and (s.not_after is null or s.not_after > now())
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
  );
$function$;

-- Use the same live permission check for previously installed quote RPCs.
create or replace function dk_quote_private.require_operator()
returns uuid language plpgsql stable security definer set search_path = ''
as $function$
begin
  if dk_quote_private.can_manage_inquiries() is not true then
    raise exception 'QUOTE_ADMIN_REQUIRED' using errcode = '42501';
  end if;
  return auth.uid();
end
$function$;

create or replace function public.dk_has_inquiry_access()
returns boolean language sql stable security invoker set search_path = ''
as $function$ select dk_quote_private.can_manage_inquiries(); $function$;

revoke all on function dk_quote_private.require_operator(),
  dk_quote_private.can_manage_inquiries(), public.dk_has_inquiry_access()
from public, anon, authenticated, service_role;
grant usage on schema dk_quote_private to authenticated;
grant execute on function dk_quote_private.can_manage_inquiries(),
  public.dk_has_inquiry_access() to authenticated;
