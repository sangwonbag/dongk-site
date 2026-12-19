// Run only after verified production deployment. Does not run in build/preview.
const origin='https://dkfloor.co.kr';
const key=process.env.INDEXNOW_KEY;
if(!process.argv.includes('--submit')||!/^[a-zA-Z0-9-]{8,128}$/.test(key||''))throw Error('Use --submit with the production INDEXNOW_KEY in the environment');
const keyLocation=origin+'/'+key+'.txt';
const proof=await fetch(keyLocation,{signal:AbortSignal.timeout(20000),redirect:'error'});
if(!proof.ok||(await proof.text()).trim()!==key)throw Error('Production ownership verification file not ready');
const sitemap=await fetch(origin+'/sitemap.xml',{signal:AbortSignal.timeout(20000),redirect:'error'});
if(!sitemap.ok)throw Error('Production sitemap unavailable');
const urls=[...new Set([...(await sitemap.text()).matchAll(/<loc>(https:\/\/dkfloor\.co\.kr\/knowledge(?:\/[a-z0-9-]+)*)<\/loc>/g)].map(m=>m[1]))];
if(!urls.length||urls.length>10000||!urls.includes(origin+'/knowledge'))throw Error('Unexpected knowledge sitemap URL set');
const response=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify({host:'dkfloor.co.kr',key,keyLocation,urlList:urls}),signal:AbortSignal.timeout(30000)});
console.log(JSON.stringify({submittedUrls:urls.length,httpStatus:response.status,accepted:[200,202].includes(response.status)}));
if(![200,202].includes(response.status))process.exitCode=1;
