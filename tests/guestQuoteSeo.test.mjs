import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { buildInquiryRow } from '../src/utils/inquiryInbox.js';
import { createProductMeta } from '../scripts/lib/seoHtml.mjs';
import { quoteProductSeo, COMMERCIAL_PRODUCT_LINKS } from '../src/data/quoteSearchSeo.mjs';

const src = fs.readFileSync(new URL('../src/services/estimateInquiryService.js', import.meta.url), 'utf8');
const f = src.slice(src.indexOf('export const createEstimateInquiry'), src.indexOf('\n};', src.indexOf('export const createEstimateInquiry')) + 3).replace('export const','const') + '\ncreateEstimateInquiry';
const input = { customer_name:'Fixture', phone:'010-0000-0000', site_address:'Fixture district', selected_items:[{ name:'AB 6741', code:'AB6741', quantity:2, price:999, unit_price:999 }] };
// Exercise the current authenticated/guest RPC adapter with a local transport.
const adapter = fs.readFileSync(new URL('../src/services/confirmedQuote.js', import.meta.url), 'utf8');
function fixture(user, rpc) {
  const submit = adapter.slice(adapter.indexOf('const errors ='), adapter.indexOf('export async function attachMyQuote'))
    .replace('export async function submitStoreQuote', 'async function submitStoreQuote');
  const supabase = { rpc, auth: { getSession: async () => ({ data: { session: { user } } }) } };
  return vm.runInNewContext(submit + '\n' + f, {
    supabase, getCurrentUser: () => user, trafficInsertFields: () => ({}),
    buildInquiryRow, formatFlooringProductName: i => i.name
  });
}
for (const user of [null,{id:'member',isLoggedIn:true}]) test('quote create uses write-only path: '+(user?'member':'guest'),async()=>{
  const writes=[];
  const create = fixture(user, async (name, args) => {
    assert.equal(name, 'dk_submit_quote_request');
    assert.equal(args.p_customer, user?.id || null);
    writes.push(args.p_request);
    return { data: { id: 'fixture-id', linked: !!args.p_customer } };
  });
  const result=await create(input);
  assert.equal(result.id,'fixture-id');assert.equal(result.linked,!!user);
  assert.equal(writes.length,1);assert.equal(writes[0].inquiry_type,'견적문의');
  assert.equal(writes[0].request_details.selected_items[0].code,'AB6741');assert.equal(writes[0].request_details.selected_items[0].quantity,2);
  assert.equal(writes[0].request_details.selected_items[0].unit_price,undefined);
});
test('quote service does not produce success on failed write',async()=>{
  const create=fixture(null, async()=>{throw new Error('fixture failure')});
  await assert.rejects(create(input),/fixture failure/);
});
test('guest quote form requires privacy and has no login redirect',()=>{
  const form=fs.readFileSync(new URL('../src/pages/Estimate/EstimateRequest.jsx',import.meta.url),'utf8');
  assert.match(form,/if \(!agreePrivacy\)/);assert.match(form,/무료 견적 신청하기/);assert.match(form,/honeypotRef\.current\?\.value/);
  assert.doesNotMatch(form,/handleGoToLogin|로그인하고 접수하기/);
});
for(const {path,label} of COMMERCIAL_PRODUCT_LINKS) test('matching prerender metadata: '+label,()=>{
  const id=decodeURIComponent(path.slice('/materials/'.length));
  const expected=quoteProductSeo(id);const actual=createProductMeta({id,name:label,category:'데코타일'});
  assert.equal(actual.title,expected.title);assert.equal(actual.description,expected.description);
  assert.equal(actual.canonical,'https://dkfloor.co.kr'+path);
  assert.match(actual.contentHtml,/commercial-flooring/);
});
test('unrelated product metadata unchanged',()=>assert.equal(quoteProductSeo('other'),null));
