-- Run after the Alimtalk migrations as the function owner. No real orders or messages.
begin;
create temp table orders (id uuid, user_id uuid, order_no text, order_number text, total_amount numeric, admin_memo text, status text, payment_status text, payment_method text, phone text, customer_phone text);
create temp table inquiries (id uuid,phone text,inquiry_type text,status text);
create temp table profiles (id uuid,phone text);
create temp table inquiry_quotes (order_id uuid,inquiry_id uuid);
create temp table alimtalk_settings (admin_phones text[],tag_key bytea,enabled_since timestamptz);
-- Use the installed target query against fixtures. The amount helper is pure.
do $fixture$
declare def text := pg_get_functiondef('dk_notifications.alimtalk_targets(text,uuid)'::regprocedure);
begin
  def := replace(def,'dk_notifications.alimtalk_targets','pg_temp.alimtalk_targets');
  def := replace(def,'dk_notifications.alimtalk_settings','pg_temp.alimtalk_settings');
  def := replace(def,'dk_quote_private.inquiry_quotes','pg_temp.inquiry_quotes');
  def := replace(def,'public.','pg_temp.');
  if position('FUNCTION pg_temp.alimtalk_targets(' in def)=0 then
    raise exception 'Target function was not isolated';
  end if;
  execute def;
end;
$fixture$;
insert into pg_temp.alimtalk_settings values(array['01000000001'],extensions.gen_random_bytes(32),now());
insert into pg_temp.profiles values ('10000000-0000-4000-8000-000000000002','010-0000-0002');
insert into pg_temp.inquiries values ('10000000-0000-4000-8000-000000000003','+82 10-0000-0003','견적문의','new');
insert into pg_temp.orders select ('20000000-0000-4000-8000-00000000000'||n)::uuid,
case when n<>6 then '10000000-0000-4000-8000-000000000002'::uuid end,'DK-'||n,null,275000,
case n when 1 then E'[추가정산] {"extra_charge_amount":20000,"extra_discount_amount":5000,"extra_charge_reason":"가공"}\n\n[입금내역] []'
when 2 then '[추가정산] {"extra_discount_amount":3500}' when 7 then '[추가정산] X' end,
case when n=4 then 'cancelled' else 'submitted' end,
case n when 3 then 'partial' when 5 then 'unpaid' else 'paid' end,
case when n=2 then 'phone_confirm' else 'bank_transfer' end,'01000000009','01000000009' from generate_series(1,8) n;
insert into pg_temp.inquiry_quotes values ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003');
create temp table observed as
select 'quote' event,audience,right(mobile,1) recipient,amount
from pg_temp.alimtalk_targets('quote','10000000-0000-4000-8000-000000000003')
union all
select r.order_no,audience,right(mobile,1),amount
from pg_temp.orders o, lateral pg_temp.alimtalk_targets('paid',o.id) r;

-- 1 is the admin, 2 the buyer, 3 the inquiry contact. 9 is delivery only.
-- DK-3/4/5/7 are partial, cancelled, unpaid or have malformed billing data.
create temp table expected as select * from (values
  ('quote','admin','1',null::numeric),('quote','customer','3',null),
  ('DK-1','admin','1',290000),('DK-1','customer','2',290000),
  ('DK-2','admin','1',271500),('DK-2','customer','3',271500),
  ('DK-6','admin','1',275000),
  ('DK-8','admin','1',275000),('DK-8','customer','2',275000)
) as expected(event,audience,recipient,amount);
do $check$
begin
  if exists(
    (select * from pg_temp.expected except all select * from pg_temp.observed)
    union all (select * from pg_temp.observed except all select * from pg_temp.expected)
  ) then raise exception 'Incorrect recipients or billing amount'; end if;
  update pg_temp.alimtalk_settings set enabled_since=null;
  if exists(select from pg_temp.alimtalk_targets('quote','10000000-0000-4000-8000-000000000003'))
    or exists(select from pg_temp.alimtalk_targets('paid','20000000-0000-4000-8000-000000000001'))
  then raise exception 'Disabled channel should generate no targets'; end if;
end;
$check$;
select count(*) as verified_messages from pg_temp.observed;
rollback;
