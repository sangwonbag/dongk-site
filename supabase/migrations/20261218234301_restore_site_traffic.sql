-- First-party anonymous traffic statistics. No account identifiers, raw referrers, IP or User-Agent.
create schema if not exists dk_site_traffic;
revoke all on schema dk_site_traffic from public, anon, authenticated;
create table dk_site_traffic.views (
  id bigint generated always as identity primary key,
  visit_id uuid not null,
  path_id text not null,
  created_at timestamptz not null default statement_timestamp(),
  minute_bucket timestamptz not null,
  unique(visit_id, path_id, minute_bucket)
);
alter table dk_site_traffic.views enable row level security;
revoke all on dk_site_traffic.views from public, anon, authenticated;
create index on dk_site_traffic.views(created_at);
create function public.dk_record_page_view(p_visit_id uuid, p_path text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_visit_id is null or p_path is null or p_path not in (
    '/', '/materials','/materials/detail','/samplebooks','/cases','/guide','/guide/detail','/estimate/request'
  ) then
    return;
  end if;
  if dk_quote_private.can_manage_inquiries() then return; end if;
  insert into dk_site_traffic.views(visit_id,path_id,minute_bucket)
  values (p_visit_id,p_path,date_trunc('minute',statement_timestamp()))
  on conflict do nothing;
end;
$$;
revoke all on function public.dk_record_page_view(uuid,text) from public, anon, authenticated;
grant execute on function public.dk_record_page_view(uuid,text) to anon, authenticated;

create function public.dk_traffic_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  kr_today timestamptz := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  cutoff timestamptz := kr_today - interval '29 days';
  result jsonb;
begin
  if not dk_quote_private.can_manage_inquiries() then
    raise exception 'traffic_admin_required' using errcode = '42501';
  end if;
  with v as (select * from dk_site_traffic.views where created_at >= cutoff and created_at < kr_today + interval '1 day')
  select jsonb_build_object(
    'todayUnique', count(distinct visit_id) filter (where created_at >= kr_today),
    'yesterdayUnique', count(distinct visit_id) filter (where created_at >= kr_today - interval '1 day' and created_at < kr_today),
    'last7DaysUnique', count(distinct visit_id) filter (where created_at >= kr_today - interval '6 days'),
    'last30DaysUnique', count(distinct visit_id),
    'totalViews', count(*),
    'topPaths', coalesce((select jsonb_agg(t order by t.count desc,t.path) from
      (select path_id as path,count(*) as count from v group by path_id order by count(*) desc,path_id limit 10) t), '[]'::jsonb),
    'recentVisits',coalesce((select jsonb_agg(t order by t.created_at desc,t.id desc) from
      (select id,created_at,path_id as page_path from v order by created_at desc,id desc limit 50) t), '[]'::jsonb)
  ) into result from v;
  return result;
end;
$$;
revoke all on function public.dk_traffic_summary() from public, anon, authenticated;
grant execute on function public.dk_traffic_summary() to authenticated;

select cron.schedule('dk-traffic-expire', '15 * * * *',
  $job$delete from dk_site_traffic.views where created_at < (date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') - interval '29 days'$job$);
