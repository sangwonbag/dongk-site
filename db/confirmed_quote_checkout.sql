-- New storefront inquiries only. Never infer an account from email, company or phone.
create schema dk_store_quotes;
revoke all on schema dk_store_quotes from public,anon,authenticated;
grant usage on schema dk_store_quotes to authenticated,anon;

create table dk_store_quotes.ownership (
  inquiry_id uuid primary key references public.inquiries(id) on delete cascade,
  owner_id uuid references auth.users(id) on delete cascade,
  receipt_hash bytea,
  created_at timestamptz not null default now(),
  attached_at timestamptz,
  accepted_revision integer,
  accepted_at timestamptz,
  constraint verified_or_guest check ((owner_id is null) = (receipt_hash is not null))
);
create index dk_store_quotes_customer on dk_store_quotes.ownership(owner_id,created_at desc);
alter table dk_store_quotes.ownership enable row level security;
revoke all on dk_store_quotes.ownership from public,anon,authenticated;

-- The caller may request a link to its own verified UUID only. A guest gets a
-- one-use random receipt returned in this response only, never in an inquiry or URL.
create function dk_store_quotes.submit(p_request jsonb, p_customer uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  target uuid:=gen_random_uuid();
  receipt text;
  label text:=btrim(p_request->>'customer_name');
  contact text:=btrim(p_request->>'phone');
  place text:=btrim(p_request->>'address');
  item jsonb;
  qty numeric;
begin
  if p_customer is not null then
    if dk_order_private.require_customer() is distinct from p_customer then
      raise exception 'ORDER_OWNER_MISMATCH' using errcode='42501';
    end if;
  else
    receipt:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  end if;
  if jsonb_typeof(p_request) is distinct from 'object' or octet_length(p_request::text)>524288
     or coalesce(label,'')='' or coalesce(place,'')='' or length(regexp_replace(coalesce(contact,''),'[^0-9]','','g')) not between 7 and 30
     or jsonb_typeof(p_request#>'{request_details,selected_items}') is distinct from 'array' then
    raise exception 'INVALID_INQUIRY' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(p_request#>'{request_details,selected_items}') loop
    if jsonb_typeof(item->'quantity') is distinct from 'number' then raise exception 'INVALID_QUANTITY'; end if;
    qty:=(item->>'quantity')::numeric;
    if qty<=0 or qty>1000000 or qty<>round(qty,2) then raise exception 'INVALID_QUANTITY'; end if;
  end loop;
  insert into public.inquiries(id,name,customer_name,phone,email,address,area,inquiry_type,message,request_details,status,is_read,dk_traffic_visit_input)
    values(target,label,label,contact,nullif(p_request->>'email',''),place,p_request->>'area','견적문의',p_request->>'message',
      p_request->'request_details','new',false,(p_request->>'dk_traffic_visit_input')::uuid);
  insert into dk_store_quotes.ownership(inquiry_id,owner_id,receipt_hash,attached_at)
    values(target,p_customer,sha256(convert_to(receipt,'UTF8')),case when p_customer is not null then now() end);
  return jsonb_build_object('id',target,'linked',p_customer is not null,'receipt',receipt);
end $$;

create function dk_store_quotes.attach(p_inquiry_id uuid,p_receipt text,p_customer uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare buyer uuid:=dk_order_private.require_customer();
begin
  if p_customer is distinct from buyer or p_receipt is null or p_receipt !~ '^[0-9a-f]{64}$' then
    raise exception 'QUOTE_LINK_INVALID' using errcode='42501';
  end if;
  update dk_store_quotes.ownership set owner_id=buyer,receipt_hash=null,attached_at=now()
  where inquiry_id=p_inquiry_id and owner_id is null and receipt_hash=sha256(convert_to(p_receipt,'UTF8'))
    and created_at>now()-interval '24 hours';
  if not found then raise exception 'QUOTE_LINK_INVALID' using errcode='42501'; end if;
  return true;
end $$;

create function dk_store_quotes.reason(linked boolean, status text, stage text, until_date text) returns text
language sql stable set search_path='' as $$
  select case
    when stage='converted' then '이미 주문으로 전환된 견적입니다.'
    when status='cancelled' then '취소된 문의입니다.'
    when not linked then '고객 계정에 연결되지 않은 문의입니다.'
    when status in ('done','failed') then '담당자에게 진행 상태를 확인해 주세요.'
    when status is distinct from 'quoted' or coalesce(stage,'') not in ('quoted','approved') then '견적을 준비하고 있습니다.'
    when nullif(until_date,'')::date < (now() at time zone 'Asia/Seoul')::date then '유효기간이 지났습니다. 새 견적을 요청해 주세요.'
    else null end;
$$;

create function dk_store_quotes.operator_status(p_inquiry_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform dk_quote_private.require_operator();
  select jsonb_build_object('customer_linked',o.owner_id is not null,'checkout_available',x.reason is null,'checkout_reason',x.reason)
    into result from public.inquiries i left join dk_store_quotes.ownership o on o.inquiry_id=i.id
    left join dk_quote_private.inquiry_quotes q on q.inquiry_id=i.id
    cross join lateral (select dk_store_quotes.reason(o.owner_id is not null,i.status,q.stage,q.quote->>'validUntil') reason) x
    where i.id=p_inquiry_id;
  if result is null then raise exception 'INQUIRY_NOT_FOUND'; end if;
  return result;
end $$;

-- Only whitelisted customer-facing fields. No admin memo, internal schedule,
-- transcript, draft amount, other owners' order identifiers or operator metadata.
create function dk_store_quotes.read_mine(p_customer uuid,p_inquiry_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  buyer uuid:=dk_order_private.require_customer();
  r record; result jsonb:='[]'; d jsonb; totals jsonb; state text; message text; lines jsonb;
begin
  if buyer is distinct from p_customer then raise exception 'ORDER_OWNER_MISMATCH' using errcode='42501'; end if;
  for r in
    select i.id,i.created_at,i.status,i.address,i.phone,i.customer_name,i.request_details,
      q.stage,q.revision,q.quote,q.order_id,q.order_no,ord.user_id as order_owner
    from dk_store_quotes.ownership o
    join public.inquiries i on i.id=o.inquiry_id
    left join dk_quote_private.inquiry_quotes q on q.inquiry_id=i.id
    left join public.orders ord on ord.id=q.order_id
    where o.owner_id=buyer and (p_inquiry_id is null or i.id=p_inquiry_id)
    order by i.created_at desc,i.id
  loop
    message:=dk_store_quotes.reason(true,r.status,r.stage,r.quote->>'validUntil');
    d:=null; totals:=null;
    state:=case when r.stage='converted' then 'converted'
      when r.status='cancelled' then 'cancelled'
      when r.status='quoted' and r.stage in ('quoted','approved') then case when message is null then r.stage else 'expired' end
      else 'pending' end;
    if state in ('quoted','approved','expired','converted') then
      totals:=dk_quote_private.quote_totals(r.quote,true);
      select coalesce(jsonb_agg(jsonb_build_object('name',item->>'name','brand',item->>'brand',
        'code',item->>'code','spec',item->>'spec','unit',item->>'unit','quantity',item->'quantity',
        'unitPrice',item->'unitPrice') order by ord),'[]'::jsonb) into lines
        from jsonb_array_elements(r.quote->'items') with ordinality as a(item,ord);
      d:=jsonb_build_object('items',lines,'labor',r.quote->'labor','demolition',r.quote->'demolition',
        'accessories',r.quote->'accessories','shipping',r.quote->'shipping','other',r.quote->'other',
        'discount',totals->'discount','vatIncluded',r.quote->'vatIncluded','validUntil',r.quote->>'validUntil','notes',r.quote->>'notes');
    end if;
    result:=result||jsonb_build_array(jsonb_build_object(
      'inquiry_id',r.id,'created_at',r.created_at,'status',r.status,'stage',state,'revision',coalesce(r.revision,0),
      'order_id',case when r.order_owner=buyer then r.order_id end,'order_no',case when r.order_owner=buyer then r.order_no end,
      'checkout_available',message is null,'checkout_reason',message,'work_type',r.request_details->>'work_type',
      'address',r.address,'customer_name',case when p_inquiry_id is not null then r.customer_name end,
      'phone',case when p_inquiry_id is not null then r.phone end,
      'selected_items',coalesce(r.request_details->'selected_items','[]'::jsonb),'quote',d,'totals',totals));
  end loop;
  return result;
end $$;

-- Same lock order as operator save/convert. The client supplies no payable prices
-- or item list. Retrying an accepted revision returns the existing receipt.
create function dk_store_quotes.checkout(p_inquiry_id uuid,p_revision integer,p_customer uuid,p_form jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  buyer uuid:=dk_order_private.require_customer();
  src public.inquiries%rowtype; own dk_store_quotes.ownership%rowtype; q dk_quote_private.inquiry_quotes%rowtype;
  d jsonb; totals jsonb; oid uuid; ono text; memo_text text; kind text; receiver text; phone text; address_detail text;
  pay text:=p_form->>'payment'; reason text;
begin
  if buyer is distinct from p_customer then raise exception 'ORDER_OWNER_MISMATCH' using errcode='42501'; end if;
  select * into own from dk_store_quotes.ownership where inquiry_id=p_inquiry_id and owner_id=buyer for update;
  if not found then raise exception 'QUOTE_NOT_FOUND' using errcode='42501'; end if;
  select * into src from public.inquiries where id=p_inquiry_id for update;
  select * into q from dk_quote_private.inquiry_quotes where inquiry_id=p_inquiry_id for update;
  if not found then raise exception 'QUOTE_NOT_READY'; end if;
  if q.order_id is not null then
    if own.accepted_revision=p_revision and exists(select from public.orders o where o.id=q.order_id and o.user_id=buyer) then
      return dk_order_private.customer_order(q.order_id)||jsonb_build_object('user_id',buyer,'confirmed_quote',true,'repeat_request',true);
    end if;
    raise exception 'QUOTE_ALREADY_CONVERTED';
  end if;
  if q.revision is distinct from p_revision then raise exception 'QUOTE_REVISION_CONFLICT'; end if;
  d:=q.quote;
  reason:=dk_store_quotes.reason(true,src.status,q.stage,d->>'validUntil');
  if reason is not null then raise exception 'QUOTE_UNAVAILABLE'; end if;
  totals:=dk_quote_private.quote_totals(d,true);
  if jsonb_typeof(p_form) is distinct from 'object' or octet_length(p_form::text)>16384
     or (p_form->'agreeOrder') is distinct from 'true'::jsonb or (p_form->'agreeDelivery') is distinct from 'true'::jsonb
     or pay is null or pay not in ('bank_transfer','store_payment')
     or p_form->'expectedTotal' is distinct from totals->'total'
     or (p_form->>'quotedAddress') is distinct from src.address then raise exception 'INVALID_QUOTE_CONFIRMATION'; end if;
  receiver:=btrim(p_form->>'name'); phone:=btrim(p_form->>'phone'); address_detail:=nullif(btrim(p_form->>'detail'),'');
  if coalesce(receiver,'')='' or length(receiver)>100 or coalesce(btrim(src.address),'')=''
    or length(regexp_replace(coalesce(phone,''),'[^0-9]','','g')) not between 10 and 15
    or length(phone)>30 or length(address_detail)>300 then raise exception 'INVALID_ORDER_CUSTOMER'; end if;
  kind:=case when src.request_details->>'work_type' in ('시공','철거만','철거 후 시공')
       or (d->>'labor')::numeric+(d->>'demolition')::numeric>0 or jsonb_array_length(d->'items')=0
       then 'construction' else 'material' end;
  memo_text:=case when pay='store_payment' then '[결제방식: 동경바닥재 매장 방문결제] ' else '' end
    || case when kind='construction' then '[시공상담전환]' else '[견적전환]' end
    || format(' [고객확정견적 EST-%s / %s차]',upper(left(p_inquiry_id::text,8)),q.revision)
    || E'\n'||format('[견적내역] 자재 %s원 | 인건비 %s원 | 철거 %s원 | 부자재 %s원 | 배송 %s원 | 기타 %s원 | 할인 %s원 | %s | 합계 %s원',
       totals->>'materials',d->>'labor',d->>'demolition',d->>'accessories',d->>'shipping',d->>'other',totals->>'discount',
       case when (d->>'vatIncluded')::boolean then '부가세 포함' else '부가세 '||(totals->>'vat')||'원' end,totals->>'total')
    || case when pay='bank_transfer' and p_form->'invoice'='true'::jsonb then E'\n[세금계산서 발행 요청]' else '' end
    || case when pay='bank_transfer' and nullif(btrim(p_form->>'payer'),'') is not null
         then E'\n[입금자명: '||left(regexp_replace(p_form->>'payer','[[:cntrl:]\[\]]','','g'),60)||']' else '' end;
  -- The existing dk_business_guard_new_order trigger checks business eligibility.
  insert into public.orders(user_id,customer_name,phone,address,address_detail,customer_phone,customer_email,customer_address,
      delivery_request_date,preferred_delivery_date,memo,subtotal,shipping_fee,total_amount,status,payment_method,payment_status,dk_traffic_visit_input)
    values(buyer,receiver,phone,src.address,address_detail,phone,src.email,concat_ws(' ',src.address,address_detail),
      q.schedule_date,q.schedule_date,memo_text,(totals->>'subtotal')::numeric,(d->>'shipping')::numeric,
      (totals->>'total')::numeric,'submitted','bank_transfer','unpaid',(p_form->>'dk_traffic_visit_input')::uuid)
    returning id,order_no into oid,ono;
  if jsonb_array_length(d->'items')>0 then
    insert into public.order_items(order_id,product_name,product_code,brand,spec,unit,quantity,unit_price,category)
      select oid,btrim(item->>'name'),nullif(item->>'code',''),nullif(item->>'brand',''),nullif(item->>'spec',''),
        coalesce(nullif(item->>'unit',''),'개'),(item->>'quantity')::numeric,(item->>'unitPrice')::numeric,
        (select min(c.name) from public.products p join public.brands b on b.id=p.brand_id join public.categories c on c.id=p.category_id
          where p.product_code=item->>'code' and b.name=item->>'brand' and p.is_active is true having count(distinct c.name)=1)
      from jsonb_array_elements(d->'items') with ordinality as a(item,ord) order by ord;
  else
    insert into public.order_items(order_id,category,product_name,unit,quantity,unit_price)
      values(oid,'용역','시공·철거 용역','식',1,(totals->>'subtotal')::numeric);
  end if;
  update dk_quote_private.inquiry_quotes set stage='converted',order_id=oid,order_no=ono,order_kind=kind,
    revision=revision+1,approved_at=now(),approved_by=buyer,updated_by=buyer,updated_at=now() where inquiry_id=p_inquiry_id;
  update dk_store_quotes.ownership set accepted_revision=p_revision,accepted_at=now() where inquiry_id=p_inquiry_id;
  update public.inquiries set status='done',is_read=true,updated_at=now() where id=p_inquiry_id;
  return dk_order_private.customer_order(oid)||jsonb_build_object('user_id',buyer,'confirmed_quote',true,'repeat_request',false);
end $$;

create function public.dk_submit_quote_request(p_request jsonb,p_customer uuid)
returns jsonb language sql security invoker set search_path='' as $$select dk_store_quotes.submit($1,$2)$$;
create function public.dk_attach_my_quote(p_inquiry_id uuid,p_receipt text,p_customer uuid)
returns boolean language sql security invoker set search_path='' as $$select dk_store_quotes.attach($1,$2,$3)$$;
create function public.dk_inquiry_checkout_status(p_inquiry_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$select dk_store_quotes.operator_status($1)$$;
create function public.dk_my_store_quotes(p_customer uuid,p_inquiry_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$select dk_store_quotes.read_mine($1,$2)$$;
create function public.dk_checkout_store_quote(p_inquiry_id uuid,p_revision integer,p_customer uuid,p_form jsonb)
returns jsonb language sql security invoker set search_path='' as $$select dk_store_quotes.checkout($1,$2,$3,$4)$$;
revoke execute on all functions in schema dk_store_quotes from public,anon,authenticated;
revoke execute on function public.dk_submit_quote_request(jsonb,uuid),public.dk_attach_my_quote(uuid,text,uuid),public.dk_inquiry_checkout_status(uuid),public.dk_my_store_quotes(uuid,uuid),public.dk_checkout_store_quote(uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function dk_store_quotes.submit(jsonb,uuid),public.dk_submit_quote_request(jsonb,uuid) to anon,authenticated;
grant execute on function dk_store_quotes.attach(uuid,text,uuid),dk_store_quotes.operator_status(uuid),dk_store_quotes.read_mine(uuid,uuid),dk_store_quotes.checkout(uuid,integer,uuid,jsonb),
  public.dk_attach_my_quote(uuid,text,uuid),public.dk_inquiry_checkout_status(uuid),public.dk_my_store_quotes(uuid,uuid),public.dk_checkout_store_quote(uuid,integer,uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
