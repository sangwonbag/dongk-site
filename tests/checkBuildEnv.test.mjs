import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBuildEnv } from '../scripts/checkBuildEnv.mjs';

const url='https://example.supabase.co';
const key='sb_publishable_fixture';
const preview={VERCEL_ENV:'preview',VERCEL:'1'};
const valid={VITE_SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:key};
const jwt=role=>Buffer.from('{"alg":"HS256"}').toString('base64url')+'.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.test';

test('photo-only Preview missing its public env reproduces the failure before prebuild',()=>{
  const errors=checkBuildEnv(preview);
  assert.ok(errors.some(x=>x.includes('Missing VITE_SUPABASE_URL')));
  assert.ok(errors.some(x=>x.includes('Missing VITE_SUPABASE_ANON_KEY')));
});
test('Preview with VITE public pair satisfies storefront and SEO',()=>{
  assert.deepEqual(checkBuildEnv({...preview,...valid}),[]);
});
test('Production with existing VITE pair remains valid',()=>{
  assert.deepEqual(checkBuildEnv({VERCEL_ENV:'production',...valid}),[]);
});
test('legacy anon JWT accepted; privileged JWT and secret rejected',()=>{
  assert.deepEqual(checkBuildEnv({...preview,...valid,VITE_SUPABASE_ANON_KEY:jwt('anon')}),[]);
  assert.ok(checkBuildEnv({...preview,...valid,VITE_SUPABASE_ANON_KEY:jwt('service_role')}).length);
  assert.ok(checkBuildEnv({...preview,...valid,SUPABASE_PUBLISHABLE_KEY:'sb_secret_fixture'}).length);
});
test('server-only aliases cannot satisfy hosted storefront',()=>{
  const errors=checkBuildEnv({...preview,SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key});
  assert.equal(errors.length,2);
  assert.ok(errors.every(x=>x.startsWith('Missing VITE_')));
});
test('offline previews, production and CI cannot bypass live SEO validation',()=>{
  for (const env of [preview,{VERCEL_ENV:'production'},{CI:'true'},{VERCEL:'1'}])
    assert.match(checkBuildEnv({...env,...valid,SEO_CATALOG_MODE:'local'}).join(' '),/Offline/);
  assert.deepEqual(checkBuildEnv({SEO_CATALOG_MODE:'local'}),[]);
});
test('unsafe URL and cross-project configurations rejected without printing values',()=>{
  const errors=checkBuildEnv({...preview,...valid,SUPABASE_URL:'https://different.supabase.co'});
  assert.match(errors.join(' '),/different Supabase origins/);
  assert.ok(!errors.join(' ').includes('different.supabase.co'));
  assert.ok(checkBuildEnv({...preview,...valid,VITE_SUPABASE_URL:'http://example.com'}).length);
});
test('missing one key will fail; no key bytes exposed',()=>{
  const errors=checkBuildEnv({...preview,VITE_SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key});
  assert.match(errors.join(' '),/Missing VITE_SUPABASE_ANON_KEY/);
  assert.ok(!errors.join(' ').includes(key));
});
