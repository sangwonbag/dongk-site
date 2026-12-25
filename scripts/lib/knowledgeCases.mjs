import fs from 'node:fs/promises';
import path from 'node:path';

const SNAPSHOT = '.seo-build/published-cases.json';
const safeText = v => String(v ?? '').trim();
export async function fetchPublicCases({url, apiKey, fetchImpl = globalThis.fetch}) {
  if (!url || !apiKey) throw new Error('Public case build requires public Supabase configuration');
  const headers = { apikey: apiKey, Accept: 'application/json', Prefer: 'count=exact' };
  if(apiKey.startsWith('eyJ')) headers.Authorization = 'Bearer '+apiKey;
  let total, rows = [];
  do {
    const endpoint = new URL('/rest/v1/construction_cases', url);
    endpoint.search = new URLSearchParams({select:'id,title,location,category,material_summary,product_id,main_image_url,image_urls,description,constructed_at,is_active,is_published,products:product_id(id,slug,product_code)',is_active:'eq.true',is_published:'eq.true',order:'id.asc',limit:'500',offset:String(rows.length)});
    const response = await fetchImpl(endpoint,{headers,signal:AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error('Published construction snapshot HTTP '+response.status);
    const match = response.headers.get('content-range')?.match(/\/(\d+)$/);
    if (!match) throw new Error('Published construction snapshot missing exact count');
    const count = Number(match[1]);
    if (total !== undefined && total !== count) throw new Error('Published cases changed during pagination');
    total = count;
    const chunk = await response.json();
    if (!Array.isArray(chunk) || chunk.length !== Math.min(500,total-rows.length)) throw new Error('Incomplete published construction snapshot');
    rows.push(...chunk);
  } while(rows.length<total);
  if(new Set(rows.map(x=>String(x.id))).size!==rows.length) throw new Error('Duplicate construction case IDs');
  return rows.filter(r=>r.is_active===true && r.is_published===true && safeText(r.id) && safeText(r.title))
    .map(r=>({id:String(r.id),title:safeText(r.title),location:safeText(r.location),category:safeText(r.category),material_summary:safeText(r.material_summary),product_id:r.product_id==null?'':String(r.product_id),main_image_url:safeText(r.main_image_url),image_urls:Array.isArray(r.image_urls)?r.image_urls.map(safeText).filter(Boolean):[],description:safeText(r.description),constructed_at:safeText(r.constructed_at),product_slug:safeText(r.products?.slug),product_code:safeText(r.products?.product_code)}));
}
export async function prepareKnowledgeCases(root, env=process.env, fetchImpl=globalThis.fetch) {
  const mode=env.SEO_CATALOG_MODE||'live';
  const rows=mode==='live'?await fetchPublicCases({url:env.SUPABASE_URL||env.VITE_SUPABASE_URL,apiKey:env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY,fetchImpl}):[];
  const output=path.join(root,SNAPSHOT);
  await fs.mkdir(path.dirname(output),{recursive:true});
  await fs.writeFile(output,JSON.stringify(rows),{mode:0o600});
  return rows;
}
export async function loadKnowledgeCases(root) {
  const rows=JSON.parse(await fs.readFile(path.join(root,SNAPSHOT),'utf8'));
  if(!Array.isArray(rows)) throw new Error('Invalid public construction snapshot');
  return rows;
}
