import fs from 'node:fs';
import path from 'node:path';
import {fetchPublicCases} from '../scripts/lib/knowledgeCases.mjs';
import {buildCasePages} from '../scripts/lib/knowledgePages.mjs';

let bundle;
export default async function handler(req,res){
  const view=req.query.view;
  res.setHeader('Cache-Control','no-store');
  if(typeof view!=='string'||! /^(xml|index|c-[0-9a-f]{16})$/.test(view))return res.status(404).end();
  try {
    bundle??=JSON.parse(fs.readFileSync(path.join(process.cwd(),'case-runtime.json'),'utf8'));
    const env=process.env;
    const cases=await fetchPublicCases({url:env.SUPABASE_URL||env.VITE_SUPABASE_URL,
      apiKey:env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY});
    const {pages}=buildCasePages(bundle.products,cases);
    let body;
    if(view==='xml'){
      const entries=pages.filter(p=>p.route.startsWith('/knowledge/cases/'))
        .map(p=>'<url><loc>https://dkfloor.co.kr'+p.route+'</loc></url>').join('\n');
      body=bundle.xml.replace('</urlset>',entries+'\n</urlset>');
      if(Buffer.byteLength(body)>52428800||body.split('<url>').length>50001)throw Error('Sitemap limit');
      res.setHeader('Content-Type','application/xml; charset=utf-8');
    }else{
      const route='/knowledge/cases'+(view==='index'?'':'/'+view);
      body=pages.find(p=>p.route===route)?.html;
      if(!body)return res.status(404).end();
      res.setHeader('Content-Type','text/html; charset=utf-8');
    }
    res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
    res.setHeader('Vercel-CDN-Cache-Control','max-age=60');
    return res.status(200).end(body);
  }catch(e){
    console.error('Case SEO unavailable',e.message);
    res.setHeader('Retry-After','60');
    return res.status(503).end();
  }
}
