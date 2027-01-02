import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkBrowserEnv, privateArtifact, publicBuildGuard } from '../scripts/publicBuildPolicy.mjs';
import { consultation } from '../server/storeChatPolicy.js';
import { SYSTEM_PROMPT } from '../server/storeChatPrompt.js';
import handler from '../api/chat.js';

test('browser config accepts normal public settings and errors never print server data', () => {
  checkBrowserEnv({VITE_SUPABASE_ANON_KEY:'public',VITE_SUPABASE_URL:'https://example.test',VITE_GOOGLE_CALENDAR_API_URL:'https://example.test',OPENAI_API_KEY:'fixture'});
  for (const name of ['VITE_SUPABASE_SERVICE_ROLE_KEY','VITE_OPENAI_API_KEY','VITE_PAYMENT_SECRET_KEY','VITE_DB_URL']) {
    assert.throws(()=>checkBrowserEnv({[name]:'fixture'}),e=>/server-only/.test(e.message)&&!e.message.includes('fixture'));
  }
});
test('do not package private configuration filenames',()=>{
  for(const path of ['.env','nested/.env.production','staging/test.key','test.pfx']) assert.equal(privateArtifact(path),true);
  for(const path of ['env-info.js','materials.pdf','sample.webp']) assert.equal(privateArtifact(path),false);
  assert.throws(()=>publicBuildGuard().generateBundle.call({error(m){throw Error(m)}},{},{'.env.local':{}}),/cannot be bundled/);
});
test('consultation keeps server instructions and only text fields; no transaction tools',()=>{
  const row={role:'user',content:'  하남 30평 상담  ',extra:'ignored'};
  let req=consultation({messages:[{role:'system',content:'old version'},row]});
  assert.deepEqual(req.messages,[{role:'system',content:SYSTEM_PROMPT},{role:'user',content:'하남 30평 상담'}]);
  assert.equal('tools' in req,false);
  assert.equal(req.store,false);
  assert.equal(consultation({messages:[row]}).messages[0].content,SYSTEM_PROMPT);
});
test('consultation redacts common personal contact formats',()=>{
  const out=consultation({messages:[{role:'user',content:'견적 요청 010-0000-0000 demo@example.test'}]});
  assert.equal(out.messages[1].content,'견적 요청 [연락처] [이메일]');
});
test('empty, mis-typed and oversized histories do not invoke a provider',()=>{
  for (const messages of [null,[],[{}],[{role:'user',content:1}],[{role:'user',content:'a'.repeat(3001)}],Array(65).fill({role:'user',content:'예시'})]) assert.equal(consultation({messages}),null);
});
test('HTTP errors are non-cacheable, contain no operational details and run offline',async()=>{
  for (const [req,want] of [[{method:'GET'},405],[{method:'POST'},415],[{method:'POST',headers:{'content-type':'application/json'},body:{}},400]]){
    const headers={};const res={setHeader(k,v){headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v}};
    await handler(req,res);
    assert.equal(res.code,want);
    assert.equal(headers['Cache-Control'],'private, no-store');
    assert.doesNotMatch(JSON.stringify(res.body),/stack|OPENAI_API_KEY/);
  }
});
test('browser headers preserve private and public route distinctions',()=>{
 const cfg=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)));
 const header=(path,key)=>cfg.headers.find(h=>h.source===path)?.headers.find(h=>h.key===key)?.value;
 assert.equal(header('/(.*)','X-Content-Type-Options'),'nosniff');
 assert.match(header('/(.*)','Content-Security-Policy'),/frame-ancestors 'self'/);
 assert.equal(header('/(.*)','Cache-Control'),undefined);
 for (const p of ['business-certificate','chat','send-order-email','process-admin-notifications'])assert.match(header('/api/'+p,'Cache-Control'),/no-store/);
});

import { checkedCheckoutLines } from '../src/utils/checkoutLines.mjs';
test('normal cart keeps VAT and the existing stepped-price rule',()=>{
 const row={price:20000, quantity:'2'};
 assert.deepEqual(checkedCheckoutLines([row]),[{quantity:2,price:22000}]);
 const bulk={brand:'서울',line:'소폭',price:80000,quantity:10};
 assert.equal(checkedCheckoutLines([bulk])[0].price,80300);
 assert.equal(row.price,20000);
});
test('no partial order, silently clamped quantity, invalid price or over-limit amount',()=>{
 const valid={price:10000,quantity:2};
 for (const quantity of [undefined,null,'',false,0,-1,'2.5',1.2,'2개',100001]) {
   assert.equal(checkedCheckoutLines([valid,{...valid,quantity}]),null);
 }
 for (const price of [null,0,-1,Number.NaN,'미정',Number.POSITIVE_INFINITY]) {
   assert.equal(checkedCheckoutLines([{...valid,price}]),null);
 }
 assert.equal(checkedCheckoutLines(Array(301).fill(valid)),null);
 assert.equal(checkedCheckoutLines([{quantity:100000,price:2000000}]),null);
});
