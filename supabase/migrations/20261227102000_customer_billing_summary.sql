-- Existing owner checks stay in dk_my_orders and the checkout RPCs.
-- Only the private projection reads the operator's memo. Return numbers, never log entries.
create or replace function dk_order_private.customer_billing_summary(
  base numeric, order_state text, pay_state text, operator_note text
) returns jsonb language plpgsql immutable security invoker set search_path = '' as $$
declare
  unverified constant jsonb := jsonb_build_object(
    'billing_verified',false,'final_billing_amount',null,'total_paid_amount',null,
    'outstanding_balance',null,'extra_charge_amount',null,'extra_discount_amount',null);
  note text := coalesce(operator_note,'');
  raw text;
  adjustment jsonb;
  logs jsonb;
  charge numeric := 0;
  discount numeric := 0;
  billed numeric;
  paid numeric := 0;
begin
  if base is null or base not between 1 and 9007199254740991 or base <> trunc(base)
     or order_state is null or order_state not in ('submitted','confirmed','preparing','delivering','installed','completed')
     or pay_state is null or pay_state not in ('paid','partial','unpaid')
  then return unverified; end if;

  -- serializeAdminMemoTags writes one JSON value per tagged line.
  -- Reject duplicate, embedded or malformed tags rather than silently defaulting to zero.
  if position('[추가정산]' in note) > 0 then
    raw := (regexp_match(note,'^[[:blank:]]*\[추가정산\][[:blank:]]*([^\r\n]+)\r?$','n'))[1];
    if regexp_count(note,'\[추가정산\]') <> 1 or raw is null
       or raw is not json object with unique keys or not pg_input_is_valid(raw,'jsonb')
    then return unverified; end if;
    adjustment := raw::jsonb;
    if not (adjustment ? 'extra_charge_amount' or adjustment ? 'extra_discount_amount')
       or (adjustment ? 'extra_charge_amount' and coalesce(adjustment->>'extra_charge_amount','') !~ '^[0-9]{1,15}$')
       or (adjustment ? 'extra_discount_amount' and coalesce(adjustment->>'extra_discount_amount','') !~ '^[0-9]{1,15}$')
    then return unverified; end if;
    charge := coalesce((adjustment->>'extra_charge_amount')::numeric,0);
    discount := coalesce((adjustment->>'extra_discount_amount')::numeric,0);
  end if;
  billed := base + charge - discount;
  if billed not between 0 and 9007199254740991 then return unverified; end if;

  if position('[입금내역]' in note) > 0 then
    raw := (regexp_match(note,'^[[:blank:]]*\[입금내역\][[:blank:]]*([^\r\n]+)\r?$','n'))[1];
    if regexp_count(note,'\[입금내역\]') <> 1 or raw is null
       or raw is not json array with unique keys or not pg_input_is_valid(raw,'jsonb')
    then return unverified; end if;
    logs := raw::jsonb;
    if exists (select from jsonb_array_elements(logs) p
               where coalesce(p->>'amount','') !~ '^[1-9][0-9]{0,15}$')
       or exists (select from jsonb_array_elements(logs) p
                  where p->>'id' is not null group by p->>'id' having count(*)>1)
    then return unverified; end if;
    select coalesce(sum((p->>'amount')::numeric),0) into paid from jsonb_array_elements(logs) p;
  end if;

  -- Legacy manual "paid" confirmations can lack a payment log.
  if pay_state='paid' and paid=0 then paid := billed; end if;
  if (pay_state='paid' and paid<>billed)
     or (pay_state='unpaid' and paid<>0)
     or (pay_state='partial' and (paid<=0 or paid>=billed))
  then return unverified; end if;

  return jsonb_build_object('billing_verified',true,'final_billing_amount',billed,
    'total_paid_amount',paid,'outstanding_balance',billed-paid,
    'extra_charge_amount',charge,'extra_discount_amount',discount);
end;
$$;

revoke all on function dk_order_private.customer_billing_summary(numeric,text,text,text)
  from public,anon,authenticated,service_role;

-- Keep the existing SECURITY DEFINER, empty search path, signature and private ACL.
-- A legacy [관리자 메모] suffix may be present in a customer-editable field.
-- Do not expose it or use it as a source for billing.
create or replace function dk_order_private.customer_order(p_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
 select jsonb_build_object(
  'id',o.id,'order_no',o.order_no,'created_at',o.created_at,'status',o.status,
  'payment_status',o.payment_status,'payment_method',o.payment_method,
  'customer_name',o.customer_name,'company_name',o.company_name,'phone',o.phone,
  'address',o.address,'address_detail',o.address_detail,'delivery_request_date',o.delivery_request_date,
  'memo',split_part(o.memo,'[관리자 메모]',1),'subtotal',o.subtotal,'shipping_fee',o.shipping_fee,'total_amount',o.total_amount,
  'order_items',coalesce((select jsonb_agg(jsonb_build_object(
     'id',i.id,'product_id',i.product_id,'category',i.category,'brand',i.brand,
     'product_name',i.product_name,'product_code',i.product_code,'spec',i.spec,'unit',i.unit,
     'quantity',i.quantity,'unit_price',i.unit_price,'image_url',i.image_url) order by i.created_at,i.id)
     from public.order_items i where i.order_id=o.id),'[]'::jsonb))
   || dk_order_private.customer_billing_summary(
        case when o.admin_memo is null and position('[관리자 메모]' in o.memo)>0 then null else o.total_amount end,
        o.status,o.payment_status,o.admin_memo)
 from public.orders o where o.id=p_id
$$;
