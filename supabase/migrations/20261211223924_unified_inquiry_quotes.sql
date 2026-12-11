-- Unified quote inbox. The storefront keeps using public.inquiries.
-- Only customer-supplied request attributes belong on that public row.
alter table public.inquiries add column if not exists request_details jsonb;

create schema if not exists dk_quote_private;
revoke all on schema dk_quote_private from public, anon, authenticated, service_role;
grant usage on schema dk_quote_private to authenticated;

-- Strip any client-supplied price, role, user link, admin or approval fields.
-- A public request can seed a form, never pricing or order ownership.
create or replace function dk_quote_private.clean_request_details()
returns trigger language plpgsql security invoker set search_path = ''
as $fn$
declare
  d jsonb := new.request_details;
  clean jsonb;
  products jsonb;
  accessories jsonb;
begin
  if d is null or d = 'null'::jsonb then
    new.request_details := null;
    return new;
  end if;
  if jsonb_typeof(d) <> 'object' then
    raise exception 'request_details must be an object' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(k,v), '{}'::jsonb) into clean
  from jsonb_each(d) as f(k,v)
  where k in ('customer_type','work_type','site_type','area_pyeong','preferred_date',
              'consultation_type','has_elevator','parking_available','extra_accessory_text',
              'site_address','site_detail_address','request_memo')
    and jsonb_typeof(v) in ('string','number','boolean');

  if jsonb_typeof(d->'selected_items') = 'array' then
    select coalesce(jsonb_agg((
      select coalesce(jsonb_object_agg(k,v), '{}'::jsonb)
      from jsonb_each(case when jsonb_typeof(item)='object' then item else '{}'::jsonb end) as f(k,v)
      where k in ('product_id','category','brand','product_code','product_name','code','name',
                  'spec','specification','unit','quantity','option_name','sort_order')
        and jsonb_typeof(v) in ('string','number')
    ) order by ord), '[]'::jsonb) into products
    from jsonb_array_elements(d->'selected_items') with ordinality as a(item,ord)
    where jsonb_typeof(item)='object';
    clean := clean || jsonb_build_object('selected_items',products);
  end if;
  if jsonb_typeof(d->'accessory_options') = 'array' then
    select coalesce(jsonb_agg(item order by ord), '[]'::jsonb) into accessories
    from jsonb_array_elements(d->'accessory_options') with ordinality as a(item,ord)
    where jsonb_typeof(item)='string';
    clean := clean || jsonb_build_object('accessory_options',accessories);
  end if;
  new.request_details := clean;
  return new;
end
$fn$;

create trigger dk_clean_request_details before insert or update of request_details
on public.inquiries for each row execute function dk_quote_private.clean_request_details();

-- No direct REST access. All writes go through the role-checked transactions below.
create table if not exists dk_quote_private.inquiry_quotes (
  inquiry_id uuid primary key references public.inquiries(id) on delete restrict,
  quote jsonb not null check (jsonb_typeof(quote) = 'object'),
  stage text not null check (stage in ('draft','quoted','approved','converted')),
  schedule_date date,
  schedule_note text not null default '',
  revision integer not null check (revision > 0),
  order_id uuid unique references public.orders(id) on delete restrict,
  order_no text,
  order_kind text check (order_kind in ('material','construction')),
  approved_at timestamptz,
  approved_by uuid,
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  check ((stage='converted') = (order_id is not null)),
  check ((stage in ('approved','converted')) = (approved_at is not null))
);
alter table dk_quote_private.inquiry_quotes enable row level security;
revoke all on table dk_quote_private.inquiry_quotes from public, anon, authenticated, service_role;

-- Membership and the active email allowlist are both required. Storefront local
-- login flags, user-controlled metadata and customer-supplied ids are never accepted.
create or replace function dk_quote_private.require_operator()
returns uuid language plpgsql stable security definer set search_path = ''
as $fn$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1
    from auth.users u
    join public.dk_ops_members m on m.user_id = u.id and m.role = 'admin'
    join dk_ops_private.authorized_emails a on a.workspace_id = m.workspace_id
      and a.role = m.role and a.email = lower(u.email)
    join public.profiles p on p.id = u.id
    where u.id = actor and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())
  ) then
    raise exception 'QUOTE_ADMIN_REQUIRED' using errcode = '42501';
  end if;
  return actor;
end
$fn$;

create or replace function dk_quote_private.quote_result(q dk_quote_private.inquiry_quotes)
returns jsonb language sql stable security invoker set search_path = ''
as $fn$
  select jsonb_build_object(
    'inquiry_id', q.inquiry_id, 'quote', q.quote, 'stage', q.stage,
    'schedule_date', q.schedule_date, 'schedule_note', q.schedule_note,
    'revision', q.revision, 'order_id', q.order_id, 'order_no', q.order_no
  );
$fn$;

-- Keep precision consistent with order_items.quantity numeric(10,2) and
-- unit_price/amount numeric(12,0). Never trust a client-provided total.
create or replace function dk_quote_private.quote_totals(q jsonb, final_quote boolean)
returns jsonb language plpgsql immutable security invoker set search_path = ''
as $fn$
declare
  entry jsonb;
  k text;
  n numeric;
  qty numeric;
  price numeric;
  materials numeric := 0;
  extras numeric := 0;
  discount numeric;
  subtotal numeric;
  vat numeric;
begin
  if jsonb_typeof(q) is distinct from 'object'
     or jsonb_typeof(q->'items') is distinct from 'array'
     or jsonb_typeof(q->'vatIncluded') is distinct from 'boolean' then
    raise exception 'INVALID_QUOTE' using errcode='22023';
  end if;
  if nullif(q->>'validUntil','') is not null then
    if q->>'validUntil' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'INVALID_VALID_UNTIL' using errcode='22023';
    end if;
    perform (q->>'validUntil')::date;
  end if;
  for entry in select value from jsonb_array_elements(q->'items') loop
    if jsonb_typeof(entry) is distinct from 'object'
       or jsonb_typeof(entry->'quantity') is distinct from 'number'
       or jsonb_typeof(entry->'unitPrice') is distinct from 'number'
       or (final_quote and (jsonb_typeof(entry->'name') is distinct from 'string'
           or nullif(btrim(entry->>'name'),'') is null)) then
      raise exception 'INVALID_QUOTE_ITEM' using errcode='22023';
    end if;
    qty := (entry->>'quantity')::numeric;
    price := (entry->>'unitPrice')::numeric;
    if qty < 0 or (final_quote and qty = 0) or round(qty,2) <> qty or qty >= 100000000
       or price < 0 or price <> round(price) or price >= 1000000000000
       or round(qty*price) >= 1000000000000 then
      raise exception 'INVALID_QUOTE_AMOUNT' using errcode='22023';
    end if;
    materials := materials + round(qty * price);
  end loop;
  foreach k in array array['labor','demolition','accessories','shipping','other','discount'] loop
    if jsonb_typeof(q->k) is distinct from 'number' then
      raise exception 'INVALID_QUOTE_FEE' using errcode='22023';
    end if;
    n := (q->>k)::numeric;
    if n < 0 or n <> round(n) or n >= 1000000000000 then
      raise exception 'INVALID_QUOTE_FEE' using errcode='22023';
    end if;
    if k <> 'discount' then extras := extras+n; end if;
  end loop;
  discount := least(materials+extras,(q->>'discount')::numeric);
  subtotal := materials + extras - discount;
  vat := case when (q->>'vatIncluded')::boolean then 0 else round(subtotal * 0.1) end;
  if subtotal+vat >= 1000000000000 or (final_quote and subtotal+vat <= 0) then
    raise exception 'INVALID_QUOTE_TOTAL' using errcode='22023';
  end if;
  return jsonb_build_object('materials',materials,'extras',extras,'discount',discount,
    'subtotal',subtotal,'vat',vat,'total',subtotal+vat);
end
$fn$;

create or replace function dk_quote_private.list_quotes()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  perform dk_quote_private.require_operator();
  return (
    select coalesce(jsonb_agg(dk_quote_private.quote_result(q) order by q.updated_at desc, q.inquiry_id), '[]'::jsonb)
    from dk_quote_private.inquiry_quotes q
  );
end
$fn$;

create or replace function dk_quote_private.save_quote(
  p_inquiry_id uuid, p_revision integer, p_quote jsonb, p_stage text,
  p_schedule_date date, p_schedule_note text
)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  actor uuid := dk_quote_private.require_operator();
  q dk_quote_private.inquiry_quotes%rowtype;
  new_stage text := p_stage;
  existing_status text;
  differs boolean;
begin
  if p_stage is null or p_stage not in ('draft','quoted','approved','converted') then
    raise exception 'INVALID_QUOTE_STAGE' using errcode='22023';
  end if;

  -- Serialize even the first save, when no private quote row exists yet.
  select status into existing_status from public.inquiries where id=p_inquiry_id for update;
  if not found then raise exception 'INQUIRY_NOT_FOUND' using errcode='P0002'; end if;
  select * into q from dk_quote_private.inquiry_quotes where inquiry_id=p_inquiry_id for update;
  if coalesce(q.revision,0) is distinct from p_revision then
    raise exception 'QUOTE_REVISION_CONFLICT' using errcode='40001';
  end if;
  perform dk_quote_private.quote_totals(p_quote,p_stage <> 'draft');
  differs := p_quote is distinct from q.quote;

  if q.order_id is not null then
    if differs or p_stage <> 'converted' then
      raise exception 'QUOTE_ALREADY_CONVERTED' using errcode='22023';
    end if;
  elsif p_stage='converted' then
    raise exception 'USE_QUOTE_CONVERSION' using errcode='22023';
  elsif p_stage='approved' then
    if q.stage is null or q.stage not in ('quoted','approved') then
      raise exception 'QUOTE_MUST_BE_ISSUED_FIRST' using errcode='22023';
    end if;
    -- Only a separately recorded confirmation of an unchanged quote is approval.
    if differs then new_stage := 'quoted'; end if;
  end if;

  insert into dk_quote_private.inquiry_quotes (
    inquiry_id,quote,stage,schedule_date,schedule_note,revision,updated_by,
    approved_at,approved_by,order_id,order_no,order_kind
  ) values (
    p_inquiry_id,p_quote,new_stage,p_schedule_date,coalesce(p_schedule_note,''),p_revision+1,actor,
    case when new_stage in ('approved','converted') then coalesce(q.approved_at,now()) end,
    case when new_stage in ('approved','converted') then coalesce(q.approved_by,actor) end,
    q.order_id,q.order_no,q.order_kind
  )
  on conflict (inquiry_id) do update set
    quote=excluded.quote,stage=excluded.stage,schedule_date=excluded.schedule_date,
    schedule_note=excluded.schedule_note,revision=excluded.revision,
    approved_at=excluded.approved_at,approved_by=excluded.approved_by,
    updated_by=excluded.updated_by,updated_at=now()
  returning * into q;

  if new_stage in ('quoted','approved') and existing_status is distinct from 'quoted' then
    update public.inquiries set status='quoted',updated_at=now() where id=p_inquiry_id;
  elsif new_stage='draft' and existing_status='quoted' then
    update public.inquiries set status='checking',updated_at=now() where id=p_inquiry_id;
  end if;
  return dk_quote_private.quote_result(q);
end
$fn$;

-- One transaction creates the submitted order and all item rows, then seals
-- the quote. The order_items trigger queues one notification sent after commit.
create or replace function dk_quote_private.convert_quote(
  p_inquiry_id uuid, p_revision integer, p_kind text
)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  actor uuid := dk_quote_private.require_operator();
  src public.inquiries%rowtype;
  q dk_quote_private.inquiry_quotes%rowtype;
  d jsonb;
  totals jsonb;
  customer text;
  sale_id uuid;
  sale_no text;
  memo_text text;
  line_count integer;
begin
  if p_kind is null or p_kind not in ('construction','material') then
    raise exception 'INVALID_ORDER_KIND' using errcode='22023';
  end if;
  select * into src from public.inquiries where id=p_inquiry_id for update;
  if not found then raise exception 'INQUIRY_NOT_FOUND' using errcode='P0002'; end if;
  select * into q from dk_quote_private.inquiry_quotes where inquiry_id=p_inquiry_id for update;
  if not found then raise exception 'QUOTE_NOT_FOUND' using errcode='P0002'; end if;
  -- A repeated click, timeout or concurrent retry returns the original order.
  if q.order_id is not null then return dk_quote_private.quote_result(q); end if;
  if q.revision is distinct from p_revision then
    raise exception 'QUOTE_REVISION_CONFLICT' using errcode='40001';
  end if;
  if q.stage <> 'approved' or q.approved_at is null then
    raise exception 'QUOTE_APPROVAL_REQUIRED' using errcode='22023';
  end if;
  if src.status='cancelled' then
    raise exception 'INQUIRY_CANCELLED' using errcode='22023';
  end if;
  customer := coalesce(nullif(btrim(src.customer_name),''),nullif(btrim(src.name),''));
  if customer is null or nullif(btrim(src.phone),'') is null or nullif(btrim(src.address),'') is null then
    raise exception 'CUSTOMER_DETAILS_REQUIRED' using errcode='22023';
  end if;
  d := q.quote;
  totals := dk_quote_private.quote_totals(d,true);
  line_count := jsonb_array_length(d->'items');
  if p_kind='material' and line_count=0 then
    raise exception 'MATERIAL_ITEMS_REQUIRED' using errcode='22023';
  end if;

  -- The existing order view recognizes only the construction marker for site work.
  -- The private quote keeps source and operator linkage. Customer-facing fields
  -- never receive internal notes, schedules, user ids or a transcript.
  memo_text := (case p_kind when 'construction' then '[시공상담전환]' else '[견적전환]' end)
    || E'\n' || format(
      '[견적내역] 자재 %s원 | 인건비 %s원 | 철거 %s원 | 부자재 %s원 | 배송 %s원 | 기타 %s원 | 할인 %s원 | %s | 합계 %s원',
      totals->>'materials', d->>'labor', d->>'demolition', d->>'accessories',
      d->>'shipping', d->>'other', totals->>'discount',
      case when (d->>'vatIncluded')::boolean then '부가세 포함'
           else '부가세 ' || (totals->>'vat') || '원' end,
      totals->>'total'
    );
  -- Inquiries have no verifiable customer account association. Use the verified
  -- operator's actual profile for this staff-entered sale, never guess by phone.
  insert into public.orders(
    user_id,customer_name,phone,address,customer_phone,customer_email,customer_address,
    delivery_request_date,preferred_delivery_date,memo,subtotal,shipping_fee,
    total_amount,status,payment_method,payment_status
  ) values (
    actor,customer,btrim(src.phone),btrim(src.address),btrim(src.phone),src.email,btrim(src.address),
    q.schedule_date,q.schedule_date,memo_text,(totals->>'subtotal')::numeric,
    (d->>'shipping')::numeric,(totals->>'total')::numeric,'submitted','phone_confirm','unpaid'
  ) returning id,order_no into sale_id,sale_no;

  -- amount is a generated column. Do not write it. Do not add artificial
  -- freight/tax/discount products to the warehouse picking list.
  if line_count > 0 then
    insert into public.order_items(
      order_id,product_name,product_code,brand,spec,unit,quantity,unit_price
    )
    select sale_id,btrim(item->>'name'),nullif(item->>'code',''),nullif(item->>'brand',''),
           nullif(item->>'spec',''),coalesce(nullif(item->>'unit',''),'평'),
           (item->>'quantity')::numeric,(item->>'unitPrice')::numeric
    from jsonb_array_elements(d->'items') with ordinality as a(item,ord)
    order by ord;
  else
    -- A service-only construction quote still needs one genuine service line.
    insert into public.order_items(order_id,category,product_name,unit,quantity,unit_price)
    values (sale_id,'용역','시공·철거 용역','식',1,(totals->>'subtotal')::numeric);
  end if;

  update dk_quote_private.inquiry_quotes
  set stage='converted',order_id=sale_id,order_no=sale_no,order_kind=p_kind,
      revision=revision+1,updated_at=now(),updated_by=actor
  where inquiry_id=p_inquiry_id returning * into q;
  update public.inquiries set status='done',is_read=true,updated_at=now() where id=p_inquiry_id;
  return dk_quote_private.quote_result(q);
end
$fn$;

-- Expose only invoker wrappers to PostgREST. The private implementations each
-- verify active, allowlisted staff membership before reading or mutating rows.
create or replace function public.dk_list_inquiry_quotes()
returns jsonb language sql stable security invoker set search_path = ''
as $fn$ select dk_quote_private.list_quotes(); $fn$;

create or replace function public.dk_save_inquiry_quote(
  p_inquiry_id uuid,p_revision integer,p_quote jsonb,p_stage text,
  p_schedule_date date,p_schedule_note text
)
returns jsonb language sql security invoker set search_path = ''
as $fn$ select dk_quote_private.save_quote($1,$2,$3,$4,$5,$6); $fn$;

create or replace function public.dk_convert_inquiry_quote(
  p_inquiry_id uuid,p_revision integer,p_kind text
)
returns jsonb language sql security invoker set search_path = ''
as $fn$ select dk_quote_private.convert_quote($1,$2,$3); $fn$;

revoke all on all functions in schema dk_quote_private from public, anon, authenticated, service_role;
revoke all on function public.dk_list_inquiry_quotes(),
  public.dk_save_inquiry_quote(uuid,integer,jsonb,text,date,text),
  public.dk_convert_inquiry_quote(uuid,integer,text) from public, anon, authenticated, service_role;
grant execute on function dk_quote_private.list_quotes(),
  dk_quote_private.save_quote(uuid,integer,jsonb,text,date,text),
  dk_quote_private.convert_quote(uuid,integer,text),
  public.dk_list_inquiry_quotes(),
  public.dk_save_inquiry_quote(uuid,integer,jsonb,text,date,text),
  public.dk_convert_inquiry_quote(uuid,integer,text) to authenticated;
