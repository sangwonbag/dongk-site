CREATE OR REPLACE FUNCTION dk_quote_private.quote_totals(q jsonb, final_quote boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION dk_quote_private.quote_result(q dk_quote_private.inquiry_quotes)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'inquiry_id', q.inquiry_id, 'quote', q.quote, 'stage', q.stage,
    'schedule_date', q.schedule_date, 'schedule_note', q.schedule_note,
    'revision', q.revision, 'order_id', q.order_id, 'order_no', q.order_no
  );
$function$
;

CREATE OR REPLACE FUNCTION dk_quote_private.save_quote(p_inquiry_id uuid, p_revision integer, p_quote jsonb, p_stage text, p_schedule_date date, p_schedule_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION dk_order_private.customer_order(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object(
  'id',o.id,'order_no',o.order_no,'created_at',o.created_at,'status',o.status,
  'payment_status',o.payment_status,'payment_method',o.payment_method,
  'customer_name',o.customer_name,'company_name',o.company_name,'phone',o.phone,
  'address',o.address,'address_detail',o.address_detail,'delivery_request_date',o.delivery_request_date,
  'memo',o.memo,'subtotal',o.subtotal,'shipping_fee',o.shipping_fee,'total_amount',o.total_amount,
  'order_items',coalesce((select jsonb_agg(jsonb_build_object(
     'id',i.id,'product_id',i.product_id,'category',i.category,'brand',i.brand,
     'product_name',i.product_name,'product_code',i.product_code,'spec',i.spec,'unit',i.unit,
     'quantity',i.quantity,'unit_price',i.unit_price,'image_url',i.image_url) order by i.created_at,i.id)
     from public.order_items i where i.order_id=o.id),'[]'::jsonb))
 from public.orders o where o.id=p_id
$function$
;
