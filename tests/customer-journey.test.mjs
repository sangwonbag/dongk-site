import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { classifyTrafficSource, trafficPath, readTrafficConsent } from '../src/lib/trafficPreferences.js';
const { PGlite } = await import('@electric-sql/pglite').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND') throw e;return {};});
test('only enumerated channels, consent v3, and public path types',()=>{
  assert.equal(classifyTrafficSource('https://dkfloor.co.kr/?utm_source=naver',''),'naver');
  assert.equal(classifyTrafficSource('https://dkfloor.co.kr/?gclid=secret',''),'paid_google');
  assert.equal(classifyTrafficSource('https://dkfloor.co.kr/','https://www.google.co.kr/search?q=private'),'google');
  assert.equal(classifyTrafficSource('https://dkfloor.co.kr/?utm_source=private','https://naver.com.evil.test/'),'other_referral');
  assert.equal(classifyTrafficSource('https://dkfloor.co.kr/','https://dkfloor.co.kr/materials'),'direct_unknown');
  assert.equal(trafficPath('/checkout'),'/checkout');
  assert.equal(trafficPath('/mypage/orders/secret'),null);
  assert.equal(readTrafficConsent({getItem:()=>JSON.stringify({analytics:true,trafficVersion:2})}),false);
});
test('private journey links only real rows, deduplicates inquiry conversion, excludes invalid orders, protects totals',{skip:!PGlite&&'Install @electric-sql/pglite to run SQL tests'},async()=>{
 const db=new PGlite();
 try {
  await db.exec(`
  create role anon; create role authenticated;
  create schema dk_quote_private;
  create function dk_quote_private.can_manage_inquiries() returns boolean language sql stable as $$select coalesce(current_setting('dk.test_admin',true),'')='yes'$$;
  create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
  create table public.brands(id bigint primary key,name text);
  create table public.products(id bigint primary key,slug text,is_active boolean,brand_id bigint,brand text,product_code text,code text,name text);
  create table public.inquiries(id uuid primary key,status text);
  create table public.orders(id uuid primary key,status text,payment_status text,total_amount numeric,created_at timestamptz default now());
  create table public.order_items(order_id uuid);
  create table dk_quote_private.inquiry_quotes(inquiry_id uuid,order_id uuid,stage text);
  grant insert on public.inquiries,public.orders to anon;
  insert into public.products values(1,'sku',true,null,'brand','SKU','SKU','product');
  `);
  await db.exec(await fs.readFile(new URL('../supabase/migrations/20261218234301_restore_site_traffic.sql',import.meta.url),'utf8'));
  await db.exec(await fs.readFile(new URL('../supabase/migrations/20261219023834_customer_journey.sql',import.meta.url),'utf8'));
  const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
  const inquiry='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', order='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', direct='cccccccc-cccc-4ccc-8ccc-cccccccccccc', cancelled='dddddddd-dddd-4ddd-8ddd-dddddddddddd', invalid='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', untracked='ffffffff-ffff-4fff-8fff-ffffffffffff';
  await db.exec(`set role anon;
    select public.dk_record_journey('${a}','naver','/materials/detail','page');
    select public.dk_record_journey('${a}','google','/materials/detail','page');
    select public.dk_record_journey('${a}','naver','/materials/detail','product_view','sku');
    select public.dk_record_journey('${a}','naver','/materials/detail','product_view','sku');
    select public.dk_record_journey('${a}','naver','/materials/detail','cart_add','sku');
    select public.dk_record_journey('${a}','naver','/materials/detail','product_view','secret');
    select public.dk_record_journey('${b}','google','/checkout','page');
    insert into public.inquiries values('${inquiry}','new','${a}');
    insert into public.orders(id,status,payment_status,total_amount,dk_traffic_visit_input) values
    ('${order}','submitted','paid',100,'${b}'),('${direct}','submitted','unpaid',200,'${b}'),
    ('${cancelled}','cancelled','paid',300,'${a}'),('${invalid}','submitted','paid',400,'${a}'),
    ('${untracked}','completed','paid',500,null);
  `);
  await assert.rejects(db.query('select public.dk_journey_summary()'),/permission denied/);
  await assert.rejects(db.query('select * from dk_site_traffic.conversions'),/permission denied/);
  await db.exec(`reset role;
    insert into public.order_items values('${order}'),('${order}'),('${direct}'),('${cancelled}'),('${untracked}');
    insert into dk_quote_private.inquiry_quotes values('${inquiry}','${order}','converted');
  `);
  assert.equal((await db.query('select count(*)::int n from public.orders where dk_traffic_visit_input is not null')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from dk_site_traffic.product_events')).rows[0].n,2);
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.dk_journey_summary()'),/traffic_admin_required/);
  await db.exec("set dk.test_admin='yes'");
  const result=(await db.query('select public.dk_journey_summary() s')).rows[0].s;
  assert.equal(result.visits,2);assert.equal(result.inquiries,1);assert.equal(result.orders,2);
  assert.equal(result.allOrders,3);assert.equal(result.paid,1);assert.equal(result.paidAmount,100);
  assert.equal(result.allPaidAmount,600);assert.equal(result.convertingVisits,2);
  assert.equal(result.sources.find(s=>s.source==='naver').orders,1);
  assert.equal(result.sources.find(s=>s.source==='naver').paid,1);
  assert.equal(result.products[0].views,1);assert.equal(result.products[0].carts,1);
  assert.ok(!JSON.stringify(result).includes(a));
 } finally {await db.close();}
});
