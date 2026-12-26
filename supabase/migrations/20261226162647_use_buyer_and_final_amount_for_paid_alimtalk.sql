-- Notification-only projection. Leave the order, payment state and delivery contact unchanged.
-- Match final_billing_amount in src/services/orderService.js. Never send the memo itself.
create or replace function dk_notifications.alimtalk_billed_amount(base numeric, memo text)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  raw text;
  adj jsonb;
  charge text;
  discount text;
  billed numeric := base;
begin
  if position('[추가정산]' in coalesce(memo,'')) > 0 then
    raw := substring(memo from '\[추가정산\][[:space:]]*(\{[^\r\n]*\})');
    -- With ambiguous adjustments, do not send an unconfirmed amount.
    if raw is null or not pg_catalog.pg_input_is_valid(raw,'jsonb')
       or regexp_count(memo,'\[추가정산\]') <> 1 then return null; end if;
    adj := raw::jsonb;
    charge := coalesce(adj->>'extra_charge_amount','0');
    discount := coalesce(adj->>'extra_discount_amount','0');
    if not (adj ? 'extra_charge_amount' or adj ? 'extra_discount_amount')
       or charge !~ '^[0-9]{1,15}$' or discount !~ '^[0-9]{1,15}$' then return null; end if;
    billed := base + charge::numeric - discount::numeric;
  end if;
  if billed between 1 and 9007199254740991 and trunc(billed)=billed then return billed; end if;
  return null;
end;
$$;

create or replace function dk_notifications.alimtalk_targets(p_kind text, p_id uuid)
returns table(audience text, mobile text, recipient_tag bytea, order_no text, amount numeric)
language sql stable set search_path = '' as $$
  with src as (
    select i.phone as phone, null::text as ref, null::numeric as total
    from public.inquiries i
    where p_kind='quote' and i.id=p_id and i.inquiry_type='견적문의'
      and i.status not in ('cancelled','failed')
    union all
    -- Both phone columns on the order describe the delivery recipient.
    -- For operator conversions user_id is the operator, never the buyer.
    select case
        when q.inquiry_id is not null then i.phone
        when o.payment_method is distinct from 'phone_confirm' then p.phone
      end,
      coalesce(nullif(o.order_no,''),o.order_number),
      dk_notifications.alimtalk_billed_amount(o.total_amount,o.admin_memo)
    from public.orders o
    left join dk_quote_private.inquiry_quotes q on q.order_id=o.id
    left join public.inquiries i on i.id=q.inquiry_id
    left join public.profiles p on p.id=o.user_id
    where p_kind='paid' and o.id=p_id and o.payment_status='paid'
      and o.status <> 'cancelled' and o.total_amount > 0
  ), candidates as (
    select s.ref, s.total, cfg.tag_key, t.role_name, t.recipient
    from src s cross join dk_notifications.alimtalk_settings cfg
    cross join lateral (
      select 'customer' as role_name,
        regexp_replace(regexp_replace(s.phone,'[ ()-]','','g'),'^\+8210','010') as recipient
      union all
      select 'admin', unnest(cfg.admin_phones)
    ) t
    where cfg.enabled_since <= now() and (p_kind='quote' or s.total is not null)
  )
  select distinct role_name, recipient,
    extensions.hmac(convert_to(recipient,'UTF8'),tag_key,'sha256'),ref,total
  from candidates where recipient ~ '^010[0-9]{8}$'
$$;

revoke all on function dk_notifications.alimtalk_billed_amount(numeric,text),
  dk_notifications.alimtalk_targets(text,uuid)
  from public,anon,authenticated,service_role;
