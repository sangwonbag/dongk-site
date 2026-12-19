-- Cutover: all raw order tables are accessible only to the already verified operator.
-- Customer identity and projection are handled by the customer RPCs.
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
-- Refuse to remove any concurrently added policy outside the inspected set.
do $$
begin
 if exists(select 1 from pg_policies where schemaname='public'
    and tablename in ('orders','order_items') and policyname not in
    ('Allow public insert orders','Allow public read orders','Allow public update orders','orders_insert_own',
     'Allow public insert order_items','Allow public read order_items','Allow public update order_items','order_items_insert_own_order',
     'dk_orders_verified_operator','dk_order_items_verified_operator')) then
   raise exception 'UNEXPECTED_ORDER_POLICY_REVIEW_REQUIRED';
 end if;
end $$;
drop policy if exists "Allow public insert orders" on public.orders;
drop policy if exists "Allow public read orders" on public.orders;
drop policy if exists "Allow public update orders" on public.orders;
drop policy if exists orders_insert_own on public.orders;
drop policy if exists dk_orders_verified_operator on public.orders;
drop policy if exists "Allow public insert order_items" on public.order_items;
drop policy if exists "Allow public read order_items" on public.order_items;
drop policy if exists "Allow public update order_items" on public.order_items;
drop policy if exists order_items_insert_own_order on public.order_items;
drop policy if exists dk_order_items_verified_operator on public.order_items;
revoke all on public.orders,public.order_items from public,anon,authenticated;
revoke insert(dk_traffic_visit_input) on public.orders from public,anon,authenticated;
grant select,insert,update,delete on public.orders,public.order_items to authenticated;
create policy dk_orders_verified_operator on public.orders for all to authenticated
 using ((select dk_quote_private.can_manage_inquiries())) with check ((select dk_quote_private.can_manage_inquiries()));
create policy dk_order_items_verified_operator on public.order_items for all to authenticated
 using ((select dk_quote_private.can_manage_inquiries())) with check ((select dk_quote_private.can_manage_inquiries()));
-- Business certificate verification remains mandatory for customers. Only the independently
-- verified operator may create an order from an approved inquiry/administrative workflow.
create or replace function dk_business_verification.guard_new_order() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if current_setting('role', true) in ('none','service_role','postgres','supabase_admin') then return new; end if;
  if dk_quote_private.can_manage_inquiries() then return new; end if;
  if (select enabled from dk_business_verification.settings) = false then return new; end if;
  if auth.uid() is null or new.user_id is distinct from auth.uid() or coalesce(auth.jwt()->>'is_anonymous', 'false')='true'
     or not exists(select 1 from dk_business_verification.submissions where user_id=auth.uid()) then
    raise exception '사업자등록증 확인을 완료한 계정으로 주문해 주세요.' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function dk_business_verification.guard_new_order() from public,anon,authenticated;
