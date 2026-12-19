import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
const { PGlite } = await import('@electric-sql/pglite').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {};
});
import { readTrafficConsent, saveTrafficConsent, trafficPath, TRAFFIC_TAB_KEY } from '../src/lib/trafficPreferences.js';

test('requires new affirmative visitor settings and discards raw or private routes', () => {
  assert.equal(readTrafficConsent({ getItem: () => '{"analytics":true}' }),false);
  assert.equal(readTrafficConsent({ getItem: () => '{"analytics":false,"trafficVersion":2}' }),false);
  assert.equal(readTrafficConsent({ getItem: () => '{"analytics":true,"trafficVersion":2}' }),false);
  assert.equal(readTrafficConsent({ getItem: () => '{"analytics":true,"trafficVersion":3,"consentedAt":"now"}' }),true);
  assert.equal(readTrafficConsent({ getItem: () => '{bad' }),false);
  assert.equal(trafficPath('/materials/a-sku'),'/materials/detail');
  assert.equal(trafficPath('/guide/flooring-price'),'/guide/detail');
  assert.equal(trafficPath('/quote'),'/estimate/request');
  assert.equal(trafficPath('/admin/analytics'),null);
  assert.equal(trafficPath('/mypage/estimates/id'),null);
  assert.equal(trafficPath('/materials?search=secret'),null);
  const writes = {};
  const storage = { getItem: () => null, setItem: (k,v) => writes[k] = v };
  const sessions = { removeItem: k => assert.equal(k,TRAFFIC_TAB_KEY) };
  saveTrafficConsent(false,storage,sessions);
  assert.equal(readTrafficConsent({getItem:k=>writes[k]}),false);
});

test('private traffic: inserts, deduplication, administrator exclusion and Korea-day summaries', { skip: !PGlite && 'Install @electric-sql/pglite in a disposable checkout to run the database integration suite.' }, async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema dk_quote_private;
      create function dk_quote_private.can_manage_inquiries()
      returns boolean language sql stable as $$select coalesce(current_setting('dk.test_admin', true),'') = 'yes'$$;
      create schema cron;
      create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    `);
    await db.exec(await fs.readFile(new URL('../supabase/migrations/20261218234301_restore_site_traffic.sql',import.meta.url),'utf8'));
    await db.exec(`set role anon;
      select public.dk_record_page_view('11111111-1111-4111-8111-111111111111','/');
      select public.dk_record_page_view('11111111-1111-4111-8111-111111111111','/');
      select public.dk_record_page_view('11111111-1111-4111-8111-111111111111','/materials');
      select public.dk_record_page_view('11111111-1111-4111-8111-111111111111','/mypage/private');
      select public.dk_record_page_view(null,'/');
    `);
    await assert.rejects(db.query('select public.dk_traffic_summary()'), /permission denied/);
    await assert.rejects(db.query('select * from dk_site_traffic.views'), /permission denied/);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.dk_traffic_summary()'), /traffic_admin_required/);
    await db.exec(`set dk.test_admin='yes'; 
      select public.dk_record_page_view('22222222-2222-4222-8222-222222222222','/');`);
    const first=(await db.query('select public.dk_traffic_summary() summary')).rows[0].summary;
    assert.equal(first.todayUnique,1);
    assert.equal(first.totalViews,2);
    assert.equal(first.last30DaysUnique,1);
    assert.equal(first.recentVisits.length,2);
    assert.deepEqual(Object.keys(first.recentVisits[0]).sort(),['created_at','id','page_path']);
    assert.equal(JSON.stringify(first).includes('11111111-'),false);
    await db.exec(`reset role; insert into dk_site_traffic.views(visit_id,path_id,created_at,minute_bucket)
    select '33333333-3333-4333-8333-333333333333','/',d,d from
    (select ((date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')-interval '1 minute') d) t;
    insert into dk_site_traffic.views(visit_id,path_id,created_at,minute_bucket)
    values ('44444444-4444-4444-8444-444444444444','/',now()-interval '35 days',now()-interval '35 days');
    set role authenticated;`);
    const days=(await db.query('select public.dk_traffic_summary() summary')).rows[0].summary;
    assert.equal(days.todayUnique,1);
    assert.equal(days.yesterdayUnique,1);
    assert.equal(days.last7DaysUnique,2);
    assert.equal(days.last30DaysUnique,2);
  } finally { await db.close(); }
});