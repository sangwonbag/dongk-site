// Submit only an explicit verified production canonical URL delta, never the
// entire sitemap on every build. Do not use Google Indexing API for products.
import { readFile } from 'node:fs/promises';
const origin='https://dkfloor.co.kr';
const key=process.env.INDEXNOW_KEY;
const i=process.argv.indexOf('--urls-file');
if(i<0||!process.argv[i+1])throw Error('Provide --urls-file <JSON array of changed canonical URLs>.');
const input=JSON.parse(await readFile(process.argv[i+1],'utf8'));
if(!Array.isArray(input)||!input.length||input.length>10000)throw Error('Expected 1..10000 explicitly changed URLs.');
const checked=input.map(value=>{
  if(typeof value!=='string')throw Error('URL must be a string');
  const u=new URL(value);
  if(u.origin!==origin||u.username||u.password||u.search||u.hash||u.pathname==='/'||!/^\/(?:materials\/[^/]+|knowledge(?:\/[^/]+)*|guide\/[^/]+|product-index(?:\/[^/]+)*|samplebooks)$/.test(u.pathname))throw Error('Only canonical public product, guide, samplebook and knowledge paths are accepted.');
  return u.href;
});
const urls=[...new Set(checked)];
const sitemap=await fetch(origin+'/sitemap.xml',{signal:AbortSignal.timeout(20000),redirect:'error'});
if(!sitemap.ok)throw Error('Production sitemap unavailable');
const urlsInSitemap=new Set([...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1].replace(/&amp;/g,'&')).href));
for(const url of urls)if(!urlsInSitemap.has(url))throw Error('URL does not exist in the live canonical sitemap.');
if(!process.argv.includes('--submit')){
  console.log(JSON.stringify({validatedCanonicalUrls:urls.length,submitted:false}));process.exit(0);
}
if(!/^[a-zA-Z0-9-]{8,128}$/.test(key||''))throw Error('Trusted deployment INDEXNOW_KEY is required.');
const keyLocation=origin+'/'+key+'.txt';
const proof=await fetch(keyLocation,{signal:AbortSignal.timeout(20000),redirect:'error'});
if(!proof.ok||(await proof.text()).trim()!==key)throw Error('Production ownership verification file not ready');
const response=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify({host:'dkfloor.co.kr',key,keyLocation,urlList:urls}),signal:AbortSignal.timeout(30000)});
console.log(JSON.stringify({submittedUrls:urls.length,httpStatus:response.status,accepted:[200,202].includes(response.status)}));
if(![200,202].includes(response.status))process.exitCode=1;
