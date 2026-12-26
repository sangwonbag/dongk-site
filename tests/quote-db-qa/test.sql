-- CI only: disposable PostgreSQL. Stub auth identities + business gate; run
-- actual quote calculations, revision control, owner binding and checkout SQL.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
set local timezone = 'UTC';
do $$
begin
  if to_regnamespace('auth') is not null or to_regclass('public.inquiries') is not null
      or to_regclass('public.orders') is not null or to_regnamespace('dk_store_quotes') is not null then
    raise exception 'Requires an empty disposable QA database';
  end if;
end $$;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema dk_quote_private;
create schema dk_order_private;
create table auth.users(id uuid primary key, operator boolean default false);
insert into auth.users values
 ('10000000-0000-4000-8000-000000000001',false),
 ('10000000-0000-4000-8000-000000000002',false),
 ('10000000-0000-4000-8000-000000000003',true);
create table public.inquiries (
  id uuid primary key, name text, customer_name text, phone text, email text, address text, area text,
  inquiry_type text, message text, request_details jsonb, status text, is_read boolean,
  admin_memo text default 'QA_INTERNAL_ADMIN_MEMO', full_transcript text default 'QA_HIDDEN_TRANSCRIPT',
  dk_traffic_visit_input uuid, created_at timestamptz default now(), updated_at timestamptz default now()
);
create table public.orders (
  id uuid primary key default gen_random_uuid(), order_no text unique default ('QA-' || gen_random_uuid()::text),
  user_id uuid references auth.users, created_at timestamptz default now(), customer_name text, phone text,
  company_name text, address text, address_detail text, customer_phone text, customer_email text, customer_address text,
  delivery_request_date date, preferred_delivery_date date, memo text, subtotal numeric, shipping_fee numeric,
  total_amount numeric, status text, payment_method text, payment_status text, dk_traffic_visit_input uuid
);
create table public.brands(id integer primary key, name text);
create table public.categories(id integer primary key, name text);
create table public.products(id integer primary key, brand_id integer references public.brands,
  category_id integer references public.categories, product_code text, is_active boolean);
insert into public.brands values (1,'KCC');
insert into public.categories values (1,'데코타일');
insert into public.products values (1,1,1,'TS5548P',true);
create table public.order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid references public.orders, product_id integer references public.products,
  product_name text, product_code text, brand text, spec text, unit text, quantity numeric, unit_price numeric,
  category text, image_url text, created_at timestamptz default now()
);
create table dk_quote_private.inquiry_quotes (
  inquiry_id uuid primary key references public.inquiries, quote jsonb not null, revision integer not null, stage text not null,
  schedule_date date, schedule_note text, updated_by uuid references auth.users, updated_at timestamptz default now(),
  approved_by uuid references auth.users, approved_at timestamptz, order_id uuid unique references public.orders,
  order_no text, order_kind text
);
create function dk_order_private.require_customer() returns uuid language plpgsql security definer set search_path='' as $$
declare id_ uuid := nullif(current_setting('qa.actor',true),'')::uuid;
begin
  if not exists(select from auth.users u where u.id=id_ and not u.operator) then
    raise exception 'ORDER_CUSTOMER_AUTH_REQUIRED' using errcode='42501';
  end if;
  return id_;
end $$;
create function dk_quote_private.require_operator() returns uuid language plpgsql security definer set search_path='' as $$
declare id_ uuid := nullif(current_setting('qa.actor',true),'')::uuid;
begin
  if not exists(select from auth.users u where u.id=id_ and u.operator) then
    raise exception 'QUOTE_ADMIN_REQUIRED' using errcode='42501';
  end if;
  return id_;
end $$;
create function public.qa_business_check() returns trigger language plpgsql as $$
begin
  if current_setting('qa.business',true) is distinct from 'approved' then
    raise exception 'QA_BUSINESS_APPROVAL_REQUIRED' using errcode='42501';
  end if;
  return new;
end $$;
create trigger dk_business_guard_new_order before insert on public.orders for each row execute function public.qa_business_check();

\ir helpers.sql
-- Mirror the operator entry point without exposing the private schema.
create function public.qa_save(id_ uuid, revision_ integer, quote_ jsonb, stage_ text) returns jsonb
language sql security definer set search_path='' as $$
  select dk_quote_private.save_quote($1,$2,$3,$4,current_date+7,'QA_INTERNAL_SCHEDULE')
$$;
\ir ../../db/confirmed_quote_checkout.sql

select set_config('qa.request',
  '{"customer_name":"샘플 구매자","phone":"01000000000","address":"검수 현장","email":"qa@example.invalid",
    "request_details":{"work_type":"자재만 구매","selected_items":[{"name":"센스타일","brand":"KCC","code":"TS5548P","unit":"BOX","quantity":1001}]}}',
  true) is not null as request_ready;

set local role anon;
do $$
declare response jsonb; request jsonb := current_setting('qa.request')::jsonb;
begin
  assert not has_function_privilege('anon','public.dk_my_store_quotes(uuid,uuid)','execute');
  assert not has_function_privilege('anon','public.dk_checkout_store_quote(uuid,integer,uuid,jsonb)','execute');
  assert not has_function_privilege('anon','public.dk_inquiry_checkout_status(uuid)','execute');
  assert not has_function_privilege('anon','public.dk_attach_my_quote(uuid,text,uuid)','execute');
  assert not has_table_privilege('anon','dk_store_quotes.ownership','SELECT');
  response:=public.dk_submit_quote_request(request,null);
  assert response->>'linked'='false' and length(response->>'receipt')=64, 'guest receipt';
  perform set_config('qa.receipt',response->>'receipt',true);
  perform set_config('qa.guest',response->>'id',true);
  response:=public.dk_submit_quote_request(request,null);
  perform set_config('qa.expired_receipt',response->>'receipt',true);
  perform set_config('qa.expired_guest',response->>'id',true);
  begin
    perform public.dk_submit_quote_request(request,'10000000-0000-4000-8000-000000000001');
    raise exception 'guest acquired account';
  exception when insufficient_privilege then assert sqlerrm='ORDER_CUSTOMER_AUTH_REQUIRED'; end;
  begin
    perform public.dk_submit_quote_request(jsonb_set(request,'{request_details,selected_items,0,quantity}','1.001'),null);
    raise exception 'invalid decimal quantity accepted';
  exception when others then assert sqlerrm='INVALID_QUANTITY',sqlerrm; end;
  raise notice 'PASS guest receipt and permission boundaries';
end $$;
reset role;
update dk_store_quotes.ownership set created_at=now()-interval '25 hours' where inquiry_id=current_setting('qa.expired_guest')::uuid;
do $$
begin
  assert not exists(select from public.inquiries i where to_jsonb(i)::text like '%'||current_setting('qa.receipt')||'%'), 'guest token leaked';
end $$;

set local role authenticated;
do $$
declare
  buyer uuid := '10000000-0000-4000-8000-000000000001';
  unrelated uuid := '10000000-0000-4000-8000-000000000002';
  admin_id uuid := '10000000-0000-4000-8000-000000000003';
  guest uuid := current_setting('qa.guest')::uuid;
  guest_token text := current_setting('qa.receipt');
  request jsonb := current_setting('qa.request')::jsonb;
  new_id uuid; response jsonb; first_order jsonb; current_quote jsonb; edited_quote jsonb; form jsonb; current_rev integer;
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  assert not has_table_privilege('authenticated','dk_store_quotes.ownership','SELECT');
  perform set_config('qa.actor',admin_id::text,true);
  response:=public.dk_inquiry_checkout_status(guest);
  assert response->>'customer_linked'='false' and response->>'checkout_available'='false';
  begin
    perform public.dk_my_store_quotes(buyer,null);
    raise exception 'operator opened customer data';
  exception when insufficient_privilege then assert sqlerrm='ORDER_CUSTOMER_AUTH_REQUIRED'; end;

  perform set_config('qa.actor',buyer::text,true);
  begin
    perform public.dk_attach_my_quote(current_setting('qa.expired_guest')::uuid,current_setting('qa.expired_receipt'),buyer);
    raise exception 'expired receipt accepted';
  exception when insufficient_privilege then assert sqlerrm='QUOTE_LINK_INVALID'; end;
  begin
    perform public.dk_attach_my_quote(guest,repeat('0',64),buyer);
    raise exception 'wrong receipt accepted';
  exception when insufficient_privilege then assert sqlerrm='QUOTE_LINK_INVALID'; end;
  assert public.dk_attach_my_quote(guest,guest_token,buyer), 'guest linking';
  perform set_config('qa.actor',unrelated::text,true);
  begin
    perform public.dk_attach_my_quote(guest,guest_token,unrelated);
    raise exception 'receipt linked twice';
  exception when insufficient_privilege then assert sqlerrm='QUOTE_LINK_INVALID'; end;
  assert public.dk_my_store_quotes(unrelated,guest)='[]'::jsonb;
  begin
    perform public.dk_my_store_quotes(buyer,guest);
    raise exception 'owner mismatch ignored';
  exception when insufficient_privilege then assert sqlerrm='ORDER_OWNER_MISMATCH'; end;
  begin
    perform public.dk_inquiry_checkout_status(guest);
    raise exception 'customer accessed admin status';
  exception when insufficient_privilege then assert sqlerrm='QUOTE_ADMIN_REQUIRED'; end;
  begin
    perform public.qa_save(guest,0,'{}','quoted');
    raise exception 'customer saved quote';
  exception when insufficient_privilege then assert sqlerrm='QUOTE_ADMIN_REQUIRED'; end;
  begin
    perform public.dk_checkout_store_quote(guest,0,unrelated,'{}');
    raise exception 'other customer checkout';
  exception when insufficient_privilege then assert sqlerrm='QUOTE_NOT_FOUND'; end;
  raise notice 'PASS guest attachment, expiry, one-time ownership and cross-account denials';

  perform set_config('qa.actor',buyer::text,true);
  response:=public.dk_submit_quote_request(request,buyer);
  new_id:=(response->>'id')::uuid;
  assert response->>'linked'='true' and response->>'receipt' is null;
  assert jsonb_array_length(public.dk_my_store_quotes(buyer,null))=2;
  response:=public.dk_my_store_quotes(buyer,new_id)->0;
  assert response->>'stage'='pending' and response#>>'{selected_items,0,quantity}'='1001';
  assert response->>'quote' is null and response->>'totals' is null;

  current_quote:=jsonb_build_object(
    'items','[{"name":"센스타일","brand":"KCC","code":"TS5548P","spec":"457.2mm","unit":"BOX","quantity":4,"unitPrice":27000,"private":"QA_HIDDEN_ITEM"}]'::jsonb,
    'labor',0,'demolition',0,'accessories',0,'shipping',5000,'other',0,'discount',3000,'vatIncluded',false,
    'validUntil',today::text,'notes','고객용 안내','internal','QA_HIDDEN_QUOTE'
  );
  perform set_config('qa.actor',admin_id::text,true);
  response:=public.qa_save(new_id,0,current_quote,'draft');
  assert response->>'stage'='draft' and response->>'revision'='1';
  assert public.dk_inquiry_checkout_status(new_id)->>'checkout_available'='false';
  perform set_config('qa.actor',buyer::text,true);
  response:=public.dk_my_store_quotes(buyer,new_id)->0;
  assert response->>'quote' is null and response->>'totals' is null and response->>'stage'='pending';
  begin
    perform public.dk_checkout_store_quote(new_id,1,buyer,'{}');
    raise exception 'draft checkout';
  exception when others then assert sqlerrm='QUOTE_UNAVAILABLE',sqlerrm; end;

  perform set_config('qa.actor',admin_id::text,true);
  response:=public.qa_save(new_id,1,current_quote,'quoted');
  assert response->>'revision'='2';
  response:=public.dk_inquiry_checkout_status(new_id);
  assert response->>'customer_linked'='true' and response->>'checkout_available'='true';
  perform set_config('qa.actor',buyer::text,true);
  response:=public.dk_my_store_quotes(buyer,new_id)->0;
  assert response->>'stage'='quoted' and response->>'checkout_available'='true';
  assert (response#>>'{totals,materials}')::numeric=108000 and (response#>>'{totals,extras}')::numeric=5000;
  assert (response#>>'{totals,discount}')::numeric=3000 and (response#>>'{totals,subtotal}')::numeric=110000;
  assert (response#>>'{totals,vat}')::numeric=11000 and (response#>>'{totals,total}')::numeric=121000;
  assert response#>>'{quote,notes}'='고객용 안내';
  assert response::text not like '%QA_HIDDEN%' and response::text not like '%QA_INTERNAL%';
  assert response->>'receipt' is null and response->>'schedule_note' is null;
  raise notice 'PASS owner submission, draft privacy, operator publication, KST, discount and VAT';

  perform set_config('qa.actor',admin_id::text,true);
  response:=public.qa_save(new_id,2,current_quote,'approved');
  assert response->>'stage'='approved';
  edited_quote:=current_quote||jsonb_build_object('discount',4000);
  response:=public.qa_save(new_id,3,edited_quote,'approved');
  assert response->>'stage'='quoted' and response->>'revision'='4', 'edit must invalidate old approval';
  begin
    perform public.qa_save(new_id,3,current_quote,'quoted');
    raise exception 'stale operator update';
  exception when sqlstate '40001' then assert sqlerrm='QUOTE_REVISION_CONFLICT'; end;
  perform set_config('qa.actor',buyer::text,true);
  begin
    perform public.dk_checkout_store_quote(new_id,2,buyer,'{}');
    raise exception 'stale order revision';
  exception when others then assert sqlerrm='QUOTE_REVISION_CONFLICT',sqlerrm; end;
  perform set_config('qa.actor',admin_id::text,true);
  perform public.qa_save(new_id,4,edited_quote,'draft');
  perform set_config('qa.actor',buyer::text,true);
  response:=public.dk_my_store_quotes(buyer,new_id)->0;
  assert response->>'stage'='pending' and response->>'quote' is null and response->>'checkout_available'='false';
  perform set_config('qa.actor',admin_id::text,true);
  perform public.qa_save(new_id,5,current_quote||jsonb_build_object('validUntil',(today-1)::text),'quoted');
  perform set_config('qa.actor',buyer::text,true);
  response:=public.dk_my_store_quotes(buyer,new_id)->0;
  assert response->>'stage'='expired' and response->>'checkout_available'='false';
  begin
    perform public.dk_checkout_store_quote(new_id,6,buyer,'{}');
    raise exception 'expired order';
  exception when others then assert sqlerrm='QUOTE_UNAVAILABLE',sqlerrm; end;
  raise notice 'PASS re-confirmation, stale revisions, withdrawal and expired quote';

  perform set_config('qa.actor',admin_id::text,true);
  response:=public.qa_save(new_id,6,current_quote,'quoted');
  current_rev:=(response->>'revision')::integer;
  perform set_config('qa.actor',buyer::text,true);
  form:='{"agreeOrder":true,"agreeDelivery":true,"payment":"bank_transfer","expectedTotal":121000,"name":"테스트","phone":"01000000000","quotedAddress":"검수 현장","detail":"테스트 호수","invoice":true,"payer":"테스트"}'::jsonb;
  begin
    perform public.dk_checkout_store_quote(new_id,current_rev,buyer,form||'{"expectedTotal":1}'::jsonb);
    raise exception 'amount mismatch';
  exception when others then assert sqlerrm='INVALID_QUOTE_CONFIRMATION',sqlerrm; end;
  begin
    perform public.dk_checkout_store_quote(new_id,current_rev,buyer,form||'{"agreeDelivery":false}'::jsonb);
    raise exception 'missing delivery consent';
  exception when others then assert sqlerrm='INVALID_QUOTE_CONFIRMATION',sqlerrm; end;
  begin
    perform public.dk_checkout_store_quote(new_id,current_rev,buyer,form||'{"quotedAddress":"다른 장소"}'::jsonb);
    raise exception 'different address';
  exception when others then assert sqlerrm='INVALID_QUOTE_CONFIRMATION',sqlerrm; end;
  begin
    perform public.dk_checkout_store_quote(new_id,current_rev,buyer,form);
    raise exception 'bypassed business gate';
  exception when insufficient_privilege then assert sqlerrm='QA_BUSINESS_APPROVAL_REQUIRED'; end;
  perform set_config('qa.business','approved',true);
  first_order:=public.dk_checkout_store_quote(new_id,current_rev,buyer,form);
  assert first_order->>'status'='submitted' and first_order->>'payment_status'='unpaid';
  assert first_order->>'user_id'=buyer::text and first_order->>'confirmed_quote'='true';
  assert (first_order->>'total_amount')::numeric=121000 and (first_order->>'shipping_fee')::numeric=5000;
  assert first_order->>'delivery_request_date' is null, 'internal work schedule must not be shown as customer delivery request';
  assert first_order#>>'{order_items,0,product_code}'='TS5548P' and first_order#>>'{order_items,0,category}'='데코타일';
  assert first_order->>'memo' like '%세금계산서%' and first_order->>'memo' like '%입금자명%';
  response:=public.dk_checkout_store_quote(new_id,current_rev,buyer,form);
  assert response->>'id'=first_order->>'id' and response->>'repeat_request'='true';
  response:=public.dk_my_store_quotes(buyer,new_id)->0;
  assert response->>'stage'='converted' and response->>'order_id'=first_order->>'id';
  perform set_config('qa.actor',admin_id::text,true);
  assert public.dk_inquiry_checkout_status(new_id)->>'checkout_available'='false';
  begin
    perform public.qa_save(new_id,current_rev+1,current_quote,'quoted');
    raise exception 'reopened converted quote';
  exception when others then assert sqlerrm='QUOTE_ALREADY_CONVERTED',sqlerrm; end;
  raise notice 'PASS amount, consent, address, business gate, unpaid order, attribution and retry idempotency';

  edited_quote:=current_quote||'{"vatIncluded":true,"items":[],"labor":300000,"shipping":0,"discount":10000}'::jsonb;
  perform public.qa_save(guest,0,edited_quote,'quoted');
  perform set_config('qa.actor',buyer::text,true);
  response:=public.dk_my_store_quotes(buyer,guest)->0;
  assert (response#>>'{totals,total}')::numeric=290000 and (response#>>'{totals,vat}')::numeric=0;
  response:=public.dk_checkout_store_quote(guest,1,buyer,form||'{"payment":"store_payment","expectedTotal":290000,"invoice":false}'::jsonb);
  assert response->>'payment_status'='unpaid' and response->>'memo' like '%매장 방문결제%';
  assert response#>>'{order_items,0,category}'='용역' and (response->>'total_amount')::numeric=290000;
  raise notice 'PASS VAT-inclusive construction quote and store payment';
end $$;
reset role;
do $$
begin
  assert (select count(*) from public.orders)=2;
  assert (select count(*) from public.order_items)=2;
  assert (select count(*) from dk_store_quotes.ownership where accepted_revision is not null)=2;
  assert (select count(*) from dk_quote_private.inquiry_quotes where stage='converted')=2;
  assert not exists(select from public.orders where payment_status <> 'unpaid');
  raise notice 'PASS exactly two independent QA orders and no duplicate';
end $$;
rollback;
\echo 'Isolated quote DB integration checks passed. All fixture data rolled back.'
