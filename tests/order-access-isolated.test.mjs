import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
const { PGlite } = await import('@electric-sql/pglite').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;return{};});
const x='11111111-1111-4111-8111-111111111111', y='22222222-2222-4222-8222-222222222222', admin='33333333-3333-4333-8333-333333333333';
const sx='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sy='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sa='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const root=new URL('../supabase/migrations/',import.meta.url);
async function migration(suffix,fallback){
 const files=await fs.readdir(root);const f=files.find(n=>n.endsWith(suffix));
 return fs.readFile(f?new URL(f,root):fallback,'utf8');
}
test('actual order APIs and RLS isolate owners, deny guest/public writes, preserve approved checkout and admin management',{skip:!PGlite&&'Install @electric-sql/pglite'},async()=>{
 const db=new PGlite();
 try{
  await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema dk_quote_private; create schema dk_business_verification;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
  create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
  create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
  create table public.profiles(id uuid primary key);
  create function dk_quote_private.can_manage_inquiries() returns boolean language sql stable security definer set search_path='' as $$select auth.uid()='${admin}'::uuid and auth.jwt()->>'session_id'='${sa}'$$;
  grant usage on schema dk_quote_private to authenticated; grant execute on function dk_quote_private.can_manage_inquiries() to authenticated;
  create table dk_business_verification.settings(enabled boolean); insert into dk_business_verification.settings values(true);
  create table dk_business_verification.submissions(user_id uuid primary key);
  insert into auth.users(id) values('${x}'),('${y}'),('${admin}');
  insert into auth.sessions(id,user_id) values('${sx}','${x}'),('${sy}','${y}'),('${sa}','${admin}');
  insert into public.profiles values('${x}'),('${y}'),('${admin}');
  insert into dk_business_verification.submissions values('${x}');
  create table public.orders(id uuid primary key default gen_random_uuid(),order_no text default gen_random_uuid()::text,user_id uuid not null references public.profiles,
    customer_name text not null,company_name text,phone text,address text,address_detail text,delivery_request_date date,memo text,
    subtotal numeric,shipping_fee numeric,total_amount numeric,status text,payment_method text,payment_status text,
    customer_phone text,customer_address text,customer_email text,preferred_delivery_date date,created_at timestamptz default now(),
    admin_memo text,dk_traffic_visit_input uuid,toss_payment_key text);
  create table public.order_items(id uuid primary key default gen_random_uuid(),order_id uuid references public.orders on delete cascade,
    product_id text,category text,brand text,product_name text not null check(product_name<>'failure'),product_code text,spec text,unit text,quantity numeric,unit_price numeric,
    image_url text,created_at timestamptz default now(),note text);
  alter table public.orders enable row level security; alter table public.order_items enable row level security;
  grant all on public.orders,public.order_items to anon,authenticated,service_role;
  create policy "Allow public read orders" on public.orders for all to anon,authenticated using(true) with check(true);
  create policy "Allow public read order_items" on public.order_items for all to anon,authenticated using(true) with check(true);
  create function dk_business_verification.guard_new_order() returns trigger language plpgsql security definer set search_path='' as $$begin return new;end;$$;
  create trigger business_guard before insert on public.orders for each row execute function dk_business_verification.guard_new_order();
  `);
  await db.exec(await migration('_secure_order_api.sql',new URL('../supabase/migrations/20261219030052_secure_order_api.sql',import.meta.url)));
  await db.exec(await migration('_enforce_order_rls.sql',new URL('../scripts/order-security-cutover.sql',import.meta.url)));
  const asUser=async(uid,session)=>db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${uid}';set request.jwt.claims='${JSON.stringify({session_id:session})}';`);
  const h={user_id:x,customer_name:'fixture',phone:'01000000000',address:'fixture',memo:'delivery',status:'completed',payment_status:'paid',admin_memo:'PRIVATE',toss_payment_key:'SECRET',total_amount:1};
  const items=[{product_id:'1',product_name:'fixture SKU',quantity:3,unit_price:25}];
  const submit=async(header=h,lines=items)=>(await db.query('select public.dk_create_customer_order($1::jsonb,$2::jsonb) as r',[JSON.stringify(header),JSON.stringify(lines)])).rows[0].r;
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from public.orders'),/permission denied/);
  await assert.rejects(db.query('select * from public.order_items'),/permission denied/);
  await assert.rejects(submit(),/permission denied/);
  await asUser(x,sx);
  assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n,0);
  await assert.rejects(submit({...h,user_id:y}),/ORDER_OWNER_MISMATCH/);
  await assert.rejects(submit(h,[...items,{product_name:'invalid',quantity:0,unit_price:1}]),/INVALID_ORDER_ITEM/);
  await assert.rejects(submit(h,[{product_name:'failure',quantity:1,unit_price:10}]),/check constraint/);
  const order=await submit();
  assert.equal(order.payment_status,'unpaid');assert.equal(order.status,'submitted');
  assert.equal(order.total_amount,75);assert.equal(order.order_items.length,1);
  assert.ok(!('admin_memo' in order));assert.ok(!('toss_payment_key' in order));
  assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n,0);
  await assert.rejects(db.query(`insert into public.order_items(order_id,product_name,quantity,unit_price) values('${order.id}','bad',1,1)`),/row-level security/);
  assert.equal((await db.query(`update public.orders set payment_status='paid' where id='${order.id}' returning id`)).rows.length,0);
  assert.equal((await db.query('select public.dk_my_orders() as r')).rows[0].r.length,1);
  assert.equal((await db.query(`delete from public.orders where id='${order.id}' returning id`)).rows.length,0);
  await asUser(y,sy);
  assert.equal((await db.query('select public.dk_my_orders() as r')).rows[0].r.length,0);
  await assert.rejects(submit({...h,user_id:y}),/사업자등록증/);
  await asUser(x,sy);
  await assert.rejects(db.query('select public.dk_my_orders()'),/ORDER_CUSTOMER_AUTH_REQUIRED/);
  await asUser(admin,sa);
  assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int n from public.order_items')).rows[0].n,1);
  const changed=await db.query(`update public.orders set payment_status='paid' where id='${order.id}' returning payment_status`);
  assert.equal(changed.rows[0].payment_status,'paid');
  await db.exec('reset role; set role service_role');
  assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n,1);
 }finally{await db.close()}
});
