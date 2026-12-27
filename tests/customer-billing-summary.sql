-- Run as the function owner after the migration. No customer rows or order triggers.
begin;
create temp table orders (id uuid, user_id uuid, order_no text, created_at timestamptz, status text,
  payment_status text, payment_method text, customer_name text, company_name text, phone text,
  address text, address_detail text, delivery_request_date date, memo text, admin_memo text,
  subtotal numeric, shipping_fee numeric, total_amount numeric);
create temp table order_items (id uuid, order_id uuid, product_id text, category text, brand text,
  product_name text, product_code text, spec text, unit text, quantity numeric, unit_price numeric,
  image_url text, created_at timestamptz);

-- Copy only the private projection against isolated fixtures.
do $fixture$
declare
  def text := pg_get_functiondef('dk_order_private.customer_order(uuid)'::regprocedure);
begin
  def := replace(def,'dk_order_private.customer_order','pg_temp.customer_order');
  def := replace(def,'public.','pg_temp.');
  if position('FUNCTION pg_temp.customer_order(' in def)=0 or position('pg_temp.orders ' in def)=0
  then raise exception 'Cannot isolate order projection'; end if;
  execute def;
end;
$fixture$;

insert into pg_temp.orders (id,status,payment_status,payment_method,memo,admin_memo,total_amount)
values
('10000000-0000-4000-8000-000000000001','submitted','partial','bank_transfer','front door',
 E'PRIVATE\n\n[추가정산] {"extra_charge_amount":25000,"extra_discount_amount":5000,"extra_charge_reason":"PRIVATE"}\n\n[입금내역] [{"id":"a","amount":30000,"memo":"PRIVATE ]"} ,{"id":"b","amount":"20000"}]',100000),
('10000000-0000-4000-8000-000000000002','submitted','unpaid','bank_transfer','front door[관리자 메모] PRIVATE',null,100000);
insert into pg_temp.order_items (order_id,product_name,quantity,unit_price)
values ('10000000-0000-4000-8000-000000000001','tile',4,25000);

do $check$
declare
  actual jsonb;
  sample record;
begin
  actual := pg_temp.customer_order('10000000-0000-4000-8000-000000000001');
  if actual is null or actual::text like '%PRIVATE%' or actual ?| array['admin_memo','payment_logs']
     or not actual @> '{"billing_verified":true,"extra_charge_amount":25000,"extra_discount_amount":5000,
       "total_amount":100000,"final_billing_amount":120000,"total_paid_amount":50000,
       "outstanding_balance":70000,"memo":"front door","order_items":[{"product_name":"tile","quantity":4}]}'
  then raise exception 'Projection or privacy check failed'; end if;
  actual := pg_temp.customer_order('10000000-0000-4000-8000-000000000002');
  if actual is null or actual::text like '%PRIVATE%'
     or not actual @> '{"billing_verified":false,"memo":"front door","outstanding_balance":null}'
  then raise exception 'Legacy private suffix escaped'; end if;

  for sample in select * from (values
    ('unpaid','submitted',null,100000,0),
    ('unpaid','confirmed','[추가정산] {"extra_discount_amount":30000}',70000,0),
    ('paid','completed','[추가정산] {"extra_charge_amount":9000}',109000,109000),
    ('paid','submitted','[입금내역] [{"amount":100000}]',100000,100000),
    ('unpaid','submitted','[추가정산] {"extra_discount_amount":100000}',0,0),
    ('partial','submitted',null,null,null),
    ('partial','submitted','[입금내역] []',null,null),
    ('partial','submitted','[입금내역] [{"amount":100000}]',null,null),
    ('partial','submitted','[입금내역] [{"amount":-1}]',null,null),
    ('partial','submitted','[입금내역] [{"amount":2.5}]',null,null),
    ('partial','submitted','[입금내역] [{"amount":1},{"amount":null}]',null,null),
    ('partial','submitted','[입금내역] [{"amount":100,"id":"a"},{"amount":100,"id":"a"}]',null,null),
    ('partial','submitted','[입금내역] [{"amount":2,"amount":3}]',null,null),
    ('partial','submitted','[입금내역] malformed',null,null),
    ('paid','completed','[입금내역] [{"amount":99999}]',null,null),
    ('unpaid','submitted','[입금내역] [{"amount":2}]',null,null),
    ('unpaid','submitted','[추가정산] {"extra_charge_amount":"bad"}',null,null),
    ('unpaid','submitted','[추가정산] {"extra_discount_amount":110000}',null,null),
    ('unpaid','submitted',E'[추가정산] {"extra_charge_amount":2}\n[추가정산] {}',null,null),
    ('unpaid','cancelled',null,null,null),
    ('paid','cancelled',null,null,null),
    ('refunded','completed',null,null,null),
    ('failed','submitted',null,null,null)
  ) s(pay,state,note,bill,paid)
  loop
    actual := dk_order_private.customer_billing_summary(100000,sample.state,sample.pay,sample.note);
    if actual is null or not actual @> jsonb_build_object('billing_verified',sample.bill is not null,
         'final_billing_amount',sample.bill,'total_paid_amount',sample.paid,'outstanding_balance',sample.bill-sample.paid)
       or (sample.bill is null and not actual @> '{"extra_charge_amount":null,"extra_discount_amount":null}')
    then raise exception 'Unexpected summary for fixture: %',sample; end if;
  end loop;
end;
$check$;
select '25 customer billing checks passed' as result;
rollback;
