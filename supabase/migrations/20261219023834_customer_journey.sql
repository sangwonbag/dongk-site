-- Consent-based first-party attribution. No raw URL, referrer, search term, or customer data.
create table dk_site_traffic.sessions (
  visit_id uuid primary key,
  source text not null check (source in ('google','naver','daum','bing','chatgpt','instagram','facebook','threads','kakao','youtube','paid_google','paid_naver','paid_other','other_referral','direct_unknown')),
  entry_path text not null,
  created_at timestamptz not null default statement_timestamp()
);
create index on dk_site_traffic.sessions(created_at);
create table dk_site_traffic.product_events (
  visit_id uuid not null references dk_site_traffic.sessions(visit_id) on delete cascade,
  product_id bigint not null,
  event_type text not null check (event_type in ('product_view','cart_add')),
  primary key(visit_id,product_id,event_type)
);
create table dk_site_traffic.conversions (
  visit_id uuid not null references dk_site_traffic.sessions(visit_id) on delete cascade,
  kind text not null check (kind in ('inquiry','order')),
  record_id uuid not null,
  primary key(kind,record_id)
);
create index on dk_site_traffic.conversions(visit_id);
alter table dk_site_traffic.sessions enable row level security;
alter table dk_site_traffic.product_events enable row level security;
alter table dk_site_traffic.conversions enable row level security;
revoke all on dk_site_traffic.sessions,dk_site_traffic.product_events,dk_site_traffic.conversions from public,anon,authenticated;

create function public.dk_record_journey(p_visit_id uuid,p_source text,p_path text,p_event text,p_product_key text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  pid bigint;
begin
  if p_visit_id is null or p_source is null or p_source not in
    ('google','naver','daum','bing','chatgpt','instagram','facebook','threads','kakao','youtube','paid_google','paid_naver','paid_other','other_referral','direct_unknown')
    or p_path is null or p_path not in ('/','/materials','/materials/detail','/samplebooks','/cases','/guide','/guide/detail','/estimate/request','/cart','/checkout')
    or p_event is null or p_event not in ('page','product_view','cart_add')
    or dk_quote_private.can_manage_inquiries() then return false; end if;
  insert into dk_site_traffic.sessions(visit_id,source,entry_path) values(p_visit_id,p_source,p_path)
    on conflict do nothing;
  if p_event='page' then
    insert into dk_site_traffic.views(visit_id,path_id,minute_bucket)
    values(p_visit_id,p_path,date_trunc('minute',statement_timestamp())) on conflict do nothing;
  elsif p_product_key is not null and length(p_product_key) <= 180 then
    -- Only canonical catalog IDs are persisted (never user input).
    select p.id into pid from public.products p
      where p.is_active and (p.slug=p_product_key or p.id::text=p_product_key)
      order by (p.slug=p_product_key) desc,p.id limit 1;
    if pid is not null then
      insert into dk_site_traffic.product_events values(p_visit_id,pid,p_event) on conflict do nothing;
    end if;
  end if;
  return true;
end;
$$;
revoke all on function public.dk_record_journey(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.dk_record_journey(uuid,text,text,text,text) to anon,authenticated;

-- Input-only field is cleared before any customer row is stored. Link only on real insert;
-- its transaction also rolls back the link if the business insert fails.
alter table public.inquiries add column dk_traffic_visit_input uuid check (dk_traffic_visit_input is null);
alter table public.orders add column dk_traffic_visit_input uuid check (dk_traffic_visit_input is null);
grant insert(dk_traffic_visit_input) on public.inquiries,public.orders to anon,authenticated;
create function dk_site_traffic.capture_conversion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  vid uuid := new.dk_traffic_visit_input;
begin
  new.dk_traffic_visit_input := null;
  if vid is null then return new; end if;
  begin
    if not dk_quote_private.can_manage_inquiries() then
      insert into dk_site_traffic.conversions(visit_id,kind,record_id)
      select s.visit_id,tg_argv[0],new.id from dk_site_traffic.sessions s
      where s.visit_id=vid and s.created_at >= (date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') - interval '29 days'
      on conflict do nothing;
    end if;
  exception when others then
    -- Optional analytics must not interrupt a quote or order.
    null;
  end;
  return new;
end;
$$;
revoke all on function dk_site_traffic.capture_conversion() from public,anon,authenticated;
create trigger dk_traffic_inquiry before insert on public.inquiries for each row execute function dk_site_traffic.capture_conversion('inquiry');
create trigger dk_traffic_order before insert on public.orders for each row execute function dk_site_traffic.capture_conversion('order');

create function public.dk_journey_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cutoff timestamptz := (date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') - interval '29 days';
  result jsonb;
begin
  if not dk_quote_private.can_manage_inquiries() then raise exception 'traffic_admin_required' using errcode='42501'; end if;
  with s as (select * from dk_site_traffic.sessions where created_at>=cutoff),
  v as (select distinct visit_id,path_id from dk_site_traffic.views where created_at>=cutoff),
  p as (select e.* from dk_site_traffic.product_events e join s using(visit_id)),
  iq as (select c.visit_id,c.record_id from dk_site_traffic.conversions c join s using(visit_id)
    join public.inquiries i on i.id=c.record_id where c.kind='inquiry' and i.status is distinct from 'cancelled'),
  all_orders as (
    select o.id,o.payment_status,o.total_amount from public.orders o
    where o.created_at>=cutoff and o.status is distinct from 'cancelled'
      and exists(select 1 from public.order_items oi where oi.order_id=o.id)
  ),
  candidates as (
    select c.visit_id,c.record_id as order_id,2 as priority from dk_site_traffic.conversions c join s using(visit_id) where c.kind='order'
    union all
    select i.visit_id,q.order_id,1 from iq i join dk_quote_private.inquiry_quotes q on q.inquiry_id=i.record_id
      where q.stage='converted' and q.order_id is not null
  ),
  attributed as (
    select distinct on (o.id) o.*,c.visit_id from all_orders o join candidates c on c.order_id=o.id order by o.id,c.priority,c.visit_id
  ),
  per_session as (
    select s.visit_id,s.source,s.entry_path,
      exists(select 1 from v where v.visit_id=s.visit_id and v.path_id='/materials/detail') as detail,
      (exists(select 1 from v where v.visit_id=s.visit_id and v.path_id='/cart') or exists(select 1 from p where p.visit_id=s.visit_id and p.event_type='cart_add')) as cart,
      exists(select 1 from v where v.visit_id=s.visit_id and v.path_id='/checkout') as checkout,
      (select count(*) from iq where iq.visit_id=s.visit_id) as inquiries,
      (select count(*) from attributed a where a.visit_id=s.visit_id) as orders,
      (select count(*) from attributed a where a.visit_id=s.visit_id and a.payment_status='paid') as paid,
      (select coalesce(sum(a.total_amount),0) from attributed a where a.visit_id=s.visit_id and a.payment_status='paid') as paid_amount
    from s
  ),
  sources as (
    select source,count(*) as visits,count(*) filter(where detail) as detail,count(*) filter(where cart) as cart,
      count(*) filter(where checkout) as checkout,sum(inquiries) as inquiries,sum(orders) as orders,
      count(*) filter(where orders>0) as converting_visits,sum(paid) as paid,sum(paid_amount) as paid_amount
    from per_session group by source
  ),
  top_products as (
    select coalesce(nullif(pr.brand,''),b.name,'') as brand,coalesce(nullif(pr.product_code,''),pr.code,pr.name) as code,
      pr.name,count(*) filter(where p.event_type='product_view') as views,
      count(*) filter(where p.event_type='cart_add') as carts
    from p join public.products pr on pr.id=p.product_id left join public.brands b on b.id=pr.brand_id
    group by pr.id,pr.brand,b.name,pr.product_code,pr.code,pr.name
    order by views desc,carts desc,pr.id limit 15
  ),
  entries as (select entry_path,count(*) as visits from per_session group by entry_path order by visits desc,entry_path limit 10)
  select jsonb_build_object(
    'since',cutoff,'visits',count(*),'detail',count(*) filter(where detail),'cart',count(*) filter(where cart),
    'checkout',count(*) filter(where checkout),'inquiries',coalesce(sum(inquiries),0),
    'orders',coalesce(sum(orders),0),'convertingVisits',count(*) filter(where orders>0),
    'paid',coalesce(sum(paid),0),'paidAmount',coalesce(sum(paid_amount),0),
    'allOrders',(select count(*) from all_orders),'allPaid',(select count(*) from all_orders where payment_status='paid'),
    'allPaidAmount',(select coalesce(sum(total_amount),0) from all_orders where payment_status='paid'),
    'sources',coalesce((select jsonb_agg(to_jsonb(x) order by x.visits desc,x.source) from sources x),'[]'::jsonb),
    'products',coalesce((select jsonb_agg(to_jsonb(x) order by x.views desc,x.carts desc,x.code) from top_products x),'[]'::jsonb),
    'entries',coalesce((select jsonb_agg(to_jsonb(x) order by x.visits desc,x.entry_path) from entries x),'[]'::jsonb)
  ) into result from per_session;
  return result;
end;
$$;
revoke all on function public.dk_journey_summary() from public,anon,authenticated;
grant execute on function public.dk_journey_summary() to authenticated;
select cron.schedule('dk-journey-expire','25 * * * *',
  $job$delete from dk_site_traffic.sessions where created_at < (date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') - interval '29 days'$job$);
