-- Customer order access: derive identity from an active server session.
create schema if not exists dk_order_private;
revoke all on schema dk_order_private from public,anon,authenticated;

create function dk_order_private.require_customer()
returns uuid language plpgsql stable security definer set search_path='' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true'
     or not exists(select 1 from auth.users u join auth.sessions s on s.user_id=u.id
      join public.profiles p on p.id=u.id where u.id=uid and s.id::text=auth.jwt()->>'session_id'
        and (s.not_after is null or s.not_after>now()) and u.deleted_at is null
        and (u.banned_until is null or u.banned_until<=now()))
     or dk_quote_private.can_manage_inquiries() then
    raise exception 'ORDER_CUSTOMER_AUTH_REQUIRED' using errcode='42501';
  end if;
  return uid;
end;
$$;
revoke all on function dk_order_private.require_customer() from public,anon,authenticated;

-- Explicit customer projection: no internal notes, payment keys, sync metadata or staff IDs.
create function dk_order_private.customer_order(p_id uuid)
returns jsonb language sql volatile security definer set search_path='' as $$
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
$$;
revoke all on function dk_order_private.customer_order(uuid) from public,anon,authenticated;

create function public.dk_my_orders()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid := dk_order_private.require_customer(); result jsonb;
begin
  select coalesce(jsonb_agg(dk_order_private.customer_order(o.id) order by o.created_at desc,o.id),'[]'::jsonb)
    into result from public.orders o where o.user_id=uid;
  return result;
end;
$$;
revoke all on function public.dk_my_orders() from public,anon,authenticated;
grant execute on function public.dk_my_orders() to authenticated;

-- One atomic insert: clients may submit only their own unpaid order request, never
-- an arbitrary owner, order status, payment status, internal note or existing item ID.
create function public.dk_create_customer_order(p_header jsonb,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := dk_order_private.require_customer();
  h public.orders%rowtype;
  item record;
  oid uuid;
  total numeric := 0;
begin
  if jsonb_typeof(p_header) is distinct from 'object' or jsonb_typeof(p_items) is distinct from 'array'
    or pg_column_size(p_header)>65536 or pg_column_size(p_items)>524288 then
    raise exception 'INVALID_ORDER_PAYLOAD' using errcode='22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 300 then
    raise exception 'INVALID_ORDER_ITEMS' using errcode='22023';
  end if;
  h := jsonb_populate_record(null::public.orders,p_header);
  if h.user_id is distinct from uid then raise exception 'ORDER_OWNER_MISMATCH' using errcode='42501'; end if;
  if coalesce(btrim(h.customer_name),'')='' or coalesce(btrim(h.address),'')=''
     or length(regexp_replace(coalesce(h.phone,''),'[^0-9]','','g')) not between 10 and 15 then
    raise exception 'INVALID_ORDER_CUSTOMER' using errcode='22023';
  end if;
  for item in select * from jsonb_to_recordset(p_items) as i(product_id text,category text,brand text,product_name text,
      product_code text,spec text,unit text,quantity numeric,unit_price numeric,image_url text) loop
    if coalesce(btrim(item.product_name),'')='' or item.quantity is null or item.unit_price is null
      or item.quantity::text in ('NaN','Infinity','-Infinity') or item.unit_price::text in ('NaN','Infinity','-Infinity')
      or item.quantity<=0 or item.quantity>100000 or item.unit_price<=0 or item.unit_price>1000000000 then
      raise exception 'INVALID_ORDER_ITEM' using errcode='22023';
    end if;
    total := total+item.quantity*item.unit_price;
  end loop;
  if total<=0 or total>100000000000 then raise exception 'INVALID_ORDER_TOTAL' using errcode='22023'; end if;
  -- The existing business verification trigger still runs and enforces the active upload setting.
  insert into public.orders (user_id,customer_name,company_name,phone,address,address_detail,delivery_request_date,memo,
    subtotal,shipping_fee,total_amount,status,payment_method,payment_status,customer_phone,customer_address,customer_email,
    preferred_delivery_date,dk_traffic_visit_input)
  values (uid,h.customer_name,h.company_name,h.phone,h.address,h.address_detail,h.delivery_request_date,h.memo,
    total,0,total,'submitted','bank_transfer','unpaid',h.phone,concat_ws(' ',h.address,h.address_detail),h.customer_email,
    h.delivery_request_date,h.dk_traffic_visit_input)
  returning id into oid;
  insert into public.order_items(order_id,product_id,category,brand,product_name,product_code,spec,unit,quantity,unit_price,image_url)
  select oid,i.product_id,i.category,i.brand,i.product_name,i.product_code,i.spec,i.unit,i.quantity,i.unit_price,i.image_url
    from jsonb_to_recordset(p_items) as i(product_id text,category text,brand text,product_name text,product_code text,
      spec text,unit text,quantity numeric,unit_price numeric,image_url text);
  return dk_order_private.customer_order(oid);
end;
$$;
revoke all on function public.dk_create_customer_order(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.dk_create_customer_order(jsonb,jsonb) to authenticated;

create index if not exists dk_orders_owner_created_idx on public.orders(user_id,created_at desc);
create index if not exists dk_order_items_order_id_idx on public.order_items(order_id);
