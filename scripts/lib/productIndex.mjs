import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { htmlEscape as esc, serializeJsonLd } from './seoHtml.mjs';

const BASE = 'https://dkfloor.co.kr';
export const PRODUCT_INDEX = '/product-index';
const PAGE_SIZE = 100;
const standard = new Map([['데코타일','decotile'],['장판','vinyl'],['마루','wood'],['벽지','wallpaper'],['카페트타일','carpet-tile'],['부자재','accessories']]);
const groups = new Map([['데코타일','decotile'],['디럭스타일','decotile'],['장판','vinyl'],['마루','wood'],['강마루','wood'],['강화마루','wood'],['원목마루','wood'],['벽지','wallpaper'],['카페트타일','carpet-tile'],['부자재','accessories'],['부자재류','accessories']]);
const groupNames = new Map([...standard].map(([name,id])=>[id,name]));
const guides = {decotile:'/guide/commercial-flooring', vinyl:'/guide/vinyl-thickness',wood:'/maru-catalogs',wallpaper:'/samplebooks','carpet-tile':'/guide',accessories:'/guide'};
const href = (url, label) => `<a href="${esc(url)}">${esc(label)}</a>`;
export const productPath = id => '/materials/' + encodeURIComponent(String(id));
export function productIndexCategory(category) {
  const categoryName = String(category || '기타 자재').trim() || '기타 자재';
  const id = groups.get(categoryName) || 'category-' + createHash('sha256').update(categoryName).digest('hex').slice(0,12);
  return {id, label:groupNames.get(id)||categoryName, path:PRODUCT_INDEX+'/'+id};
}
function pagePath(group,index) { return group.path + (index===0?'':'/page/'+(index+1)); }
export function makeProductIndex(products) {
  const byGroup = new Map();
  for (const item of products) {
    if (!item.id) throw new Error('Missing product id in index');
    const group = productIndexCategory(item.category);
    if (!byGroup.has(group.id)) byGroup.set(group.id,{...group,items:[]});
    byGroup.get(group.id).items.push(item);
  }
  const sections = [...byGroup.values()].sort((a,b)=>a.label.localeCompare(b.label,'ko'));
  const idSeen=new Set();
  for(const group of sections) {
    group.items.sort((a,b)=>[a.brand,a.line,a.code,a.name,a.id].map(x=>String(x||'')).join('\u0000').localeCompare([b.brand,b.line,b.code,b.name,b.id].map(x=>String(x||'')).join('\u0000'),'ko',{numeric:true}));
    for(const p of group.items){if(idSeen.has(String(p.id)))throw new Error('Duplicate product index id');idSeen.add(String(p.id))}
  }
  const pages=[{route:PRODUCT_INDEX,title:'바닥재·벽지 제품 품번 전체 목록 | 동경바닥재',description:'브랜드 및 자재 종류별로 제품명, 품번, 규격을 확인하고 상세 상품으로 이동하세요.',groups:sections}];
  for(const group of sections) {
    const count=Math.ceil(group.items.length/PAGE_SIZE);
    for(let i=0;i<count;i++){
      const items=group.items.slice(i*PAGE_SIZE,(i+1)*PAGE_SIZE);
      pages.push({route:pagePath(group,i),title:`${group.label} 제품·품번 목록${count>1?' ('+(i+1)+'/'+count+')':''} | 동경바닥재`,description:`${group.label} 브랜드별 제품명, 품번, 확인 가능한 규격 목록입니다. 전체 ${group.items.length}개 중 ${i*PAGE_SIZE+1}~${i*PAGE_SIZE+items.length}번째 자재를 확인하세요.`,group,items,index:i,count});
    }
  }
  return pages;
}
export function renderProductIndex(page) {
  const canonical=BASE+page.route;
  const catalog=page.groups ? `<ul class="category-list">${page.groups.map(g=>`<li>${href(g.path,g.label)} <span>${g.items.length}개</span></li>`).join('')}</ul>` :
    `<p>브랜드·품번순 목록입니다. 제품명을 누르면 규격과 구매 전 확인 내용을 볼 수 있습니다.</p><ul class="products">${page.items.map(p=>{
       const label=[p.brand,p.name,p.code && !String(p.name||'').toLowerCase().includes(String(p.code).toLowerCase())?p.code:''].filter(Boolean).join(' ');
       const specs=[p.thickness,p.specs?.size||p.size_text||p.spec].filter(Boolean).join(' · ');
       return `<li>${href(productPath(p.id),label||p.id)}${specs?`<span>${esc(specs)}</span>`:''}</li>`
     }).join('')}</ul><nav aria-label="페이지" class="pagination">${Array.from({length:page.count},(_,i)=>i===page.index?`<strong aria-current="page">${i+1}</strong>`:href(pagePath(page.group,i),i+1)).join('')}</nav>`;
  const nav=page.group?href(PRODUCT_INDEX,'전체 제품 목록')+' · '+href('/materials?category='+encodeURIComponent(page.group.label),'자재찾기')+' · '+href(guides[page.group.id]||'/guide','관련 가이드') : href('/materials','자재찾기')+' · '+href('/guide','구매 가이드')+' · '+href('/samplebooks','샘플북')+' · '+href('/knowledge/brands','브랜드별 제품 정보');
  const crumbs=[{ '@type':'ListItem',position:1,name:'홈',item:BASE+'/' },{'@type':'ListItem',position:2,name:'전체 제품 목록',item:BASE+PRODUCT_INDEX}];
  if(page.group)crumbs.push({'@type':'ListItem',position:3,name:page.group.label,item:canonical});
  const json={'@context':'https://schema.org','@graph':[{'@type':'CollectionPage',name:page.title,url:canonical,description:page.description,inLanguage:'ko-KR'},{'@type':'BreadcrumbList',itemListElement:crumbs}]};
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(page.title)}</title><meta name="description" content="${esc(page.description)}"><meta name="robots" content="index, follow"><link rel="canonical" href="${esc(canonical)}"><link rel="icon" href="/dk-favicon-transparent-32x32.png"><script type="application/ld+json">${serializeJsonLd(json)}</script><style>body{margin:0;background:#f7f7f6;color:#222;font:16px/1.6 system-ui,sans-serif}header,main,footer{max-width:960px;margin:auto;padding:18px 22px}header,footer{border-bottom:1px solid #ddd}h1{font-size:clamp(1.4rem,4vw,2rem)}a{color:#27436b;text-underline-offset:3px}a:focus-visible{outline:2px solid #27436b}.products,.category-list{list-style:none;padding:0;margin:16px 0;background:white;border:1px solid #ddd;border-radius:8px}.products li,.category-list li{padding:12px 16px;border-bottom:1px solid #eee;overflow-wrap:anywhere}.products li:last-child,.category-list li:last-child{border:0}.products span,.category-list span{display:block;color:#555;font-size:.9rem}.pagination{display:flex;gap:8px;flex-wrap:wrap}.pagination a,.pagination strong{padding:6px 12px;border:1px solid #d7dcdf;border-radius:6px}.pagination strong{background:#27436b;color:white}</style></head><body><header>${href('/','동경바닥재')} · ${nav}</header><main><h1>${esc(page.title.replace(' | 동경바닥재',''))}</h1><p>${esc(page.description)}</p>${catalog}</main><footer>${href('/estimate','견적문의')} · ${href('/materials','자재찾기')} · ${href('/guide','구매 가이드')}</footer></body></html>`;
}
export function writeProductIndex(dist,products) {
  const pages=makeProductIndex(products);
  for(const page of pages){const output=path.join(dist,page.route.slice(1)+'.html');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,renderProductIndex(page))}
  return pages;
}
