import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { htmlEscape as esc, serializeJsonLd } from './seoHtml.mjs';
import { productPath } from './productIndex.mjs';
import { normalizeCaseBrand, splitCaseMaterials, caseChunkHasSku } from '../../src/utils/constructionCaseMatcher.js';

const BASE='https://dkfloor.co.kr', ROOT='/knowledge', LIMIT=100;
const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const hash=v=>createHash('sha256').update(v).digest('hex').slice(0,16);
const a=(url,label)=>'<a href="'+esc(url)+'">'+esc(label)+'</a>';
const label=p=>[p.brand,p.name,p.code&&!norm(p.name).includes(norm(p.code))?p.code:''].filter(Boolean).join(' ');
const brandLabel=name=>norm(name)==='유니'?'KDF 유니데코 데코타일':name;
const dim=p=>[p.specs?.size||p.size_text,p.thickness||p.specs?.thickness,p.specs?.packing,p.specs?.area].filter(Boolean).join(' · ');
const orderBrands=['KCC','동신','유성','LX','재영','우성','녹수','현대','이건마루','동화','구정','대진','아이바닥'];
const aliases=new Map([['kcc','kcc'],['동신','dongshin'],['유성','yousung'],['lx','lx'],['재영','jaeyoung'],['우성','woosung'],['녹수','nox'],['현대','hyundai'],['이건마루','eagon'],['동화','dongwha'],['구정','kujung'],['대진','daejin'],['아이바닥','ibadak']]);
export const brandRoute=brand=>ROOT+'/brands/'+(aliases.get(norm(brand))||'b-'+hash(norm(brand)));
export const caseRoute=id=>ROOT+'/cases/c-'+hash(String(id));
const hubLinks=[['브랜드별 자재 정보',ROOT+'/brands'],['자재 수량 계산기',ROOT+'/calculators'],['단종·대체 자재 확인',ROOT+'/lookup'],['실제 시공사례',ROOT+'/cases']];
const nav=hubLinks.map(([l,u])=>a(u,l)).join(' · ');
const safeImage=v=>{
  if(!String(v??'').trim())return '';
  try {
    const u=new URL(String(v),BASE);
    if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return '';
    const ok=(u.hostname==='dkfloor.co.kr'&&u.pathname.startsWith('/images/'))
      ||(u.hostname==='raw.githubusercontent.com'&&/^\/sangwonbag\/dongk-site\/[a-f0-9]{40}\/public\/images\//i.test(u.pathname))
      ||(u.hostname==='ymoshkaiwvnmhhcglpjj.supabase.co'&&u.pathname.startsWith('/storage/v1/object/public/portfolio-images/'));
    return ok?u.href:'';
  }catch{return '';}
};
function productList(products) {
  return '<ul class="products">'+products.map(p=>'<li>'+a(productPath(p.id),label(p))+(dim(p)?'<small>'+esc(dim(p))+'</small>':'')+'</li>').join('')+'</ul>';
}
function page(route,title,description,body,extra='',metadata={}) {
  const canonical=BASE+route;
  const ld={'@context':'https://schema.org','@type':'WebPage',...metadata,name:title,description,url:canonical,inLanguage:'ko-KR',publisher:{'@type':'Organization',name:'동경바닥재',url:BASE}};
  return {route,html:`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | 동경바닥재</title><meta name="description" content="${esc(description)}"><meta name="robots" content="index, follow"><link rel="canonical" href="${canonical}"><link rel="stylesheet" href="/knowledge-assets/knowledge.css"><link rel="icon" href="/dk-favicon-transparent-32x32.png"><script type="application/ld+json">${serializeJsonLd(ld)}</script></head><body><header><a href="/" class="logo">동경바닥재</a><nav>${a(ROOT,'자재 정보센터')} · ${nav}</nav></header><main><h1>${esc(title)}</h1><p class="lead">${esc(description)}</p>${body}</main><footer>${a('/materials','자재찾기')} · ${a('/samplebooks','샘플북')} · ${a('/guide','구매 가이드')} · ${a('/estimate','무료 견적문의')}</footer>${extra}</body></html>`};
}
const counted=(arr,key)=>{
  const map=new Map();
  for(const p of arr){const v=String(key(p)||'').trim();if(v)map.set(v,(map.get(v)||0)+1)}
  return [...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'));
};
export function resolveCaseProduct(c, products) {
  // Explicit saved FK/slug only. Aliases may represent DB IDs; do not use a bare reused SKU.
  const keys=new Set([c.product_id,c.product_slug].filter(Boolean).map(String));
  if(!keys.size) return null;
  const matched=products.filter(p=>[p.id,...(p._seoAliases||[])].some(k=>keys.has(String(k))));
  return matched.length===1?matched[0]:null;
}
// An explicit saved FK is authoritative. Extra links require a unique
// manufacturer + literal alphanumeric SKU in a separate material chunk.
export function resolveCaseProducts(c,products,{byKey,byBrand}={}) {
  const primary=resolveCaseProduct(c,byKey?[...new Set([...(byKey.get(String(c.product_id))||[]),...(byKey.get(String(c.product_slug))||[])])]:products);
  if((c.product_id||c.product_slug)&&!primary)return [];
  const chunks=splitCaseMaterials(c.material_summary);
  const out=primary?[primary]:[];
  if(primary&&chunks.length<=1)return out;
  const explicit=new Set([normalizeCaseBrand(c.title),...chunks.map(normalizeCaseBrand)].filter(Boolean));
  const inherited=explicit.size===1?[...explicit][0]:'';
  for(const chunk of chunks){
    const brand=normalizeCaseBrand(chunk)||inherited;
    if(!brand)continue;
    const candidates=(byBrand?.get(brand)||products.filter(p=>normalizeCaseBrand(p.brand)===brand)).filter(p=>caseChunkHasSku(chunk,p.code));
    if(candidates.length===1&&!out.some(p=>p.id===candidates[0].id))out.push(candidates[0]);
  }
  return out;
}
const shortNames={서울특별시:'서울',세종특별자치시:'세종',경기도:'경기',충청남도:'충남',충청북도:'충북',전라남도:'전남',전라북도:'전북',전북특별자치도:'전북',경상남도:'경남',경상북도:'경북',강원특별자치도:'강원',제주특별자치도:'제주'};
const shorten=w=>shortNames[w]||w.replace(/광역시$/,'');
const placeKey=w=>shorten(w).replace(/^([가-힣]{2,})(시|군|구)$/,'$1').replace(/\d+동$/,'동');
function regionTitle(place,title) {
  if(!place)return title;
  const keys=new Set(place.split(' ').map(placeKey));
  const words=title.trim().split(/\s+/);
  while(words.length && keys.has(placeKey(words[0])))words.shift();
  return [place,...words].join(' ');
}

export function buildKnowledge(products,cases) {
  const brands=new Map();
  for(const p of products) {const k=norm(p.brand);if(!k)continue;if(!brands.has(k))brands.set(k,{name:p.brand,items:[]});brands.get(k).items.push(p);}
  const sorted=[...brands.values()].sort((a,b)=>{
    const rank=v=>orderBrands.indexOf(v)<0?999:orderBrands.indexOf(v);
    return rank(a.name)-rank(b.name)||a.name.localeCompare(b.name,'ko');
  });
  const groupRoute=new Map(sorted.map(g=>[norm(g.name),brandRoute(g.name)]));
  const pages=[];
  const links=hubLinks.map(([l,u])=>'<li>'+a(u,l)+'</li>').join('');
  pages.push(page(ROOT,'바닥재·벽지 전문 정보센터','동경바닥재의 실제 공개 상품 규격, 자재 수량 계산, 품번 확인과 시공 정보입니다.','<ul class="products">'+links+'</ul><p>자재는 제조사 카탈로그와 현장 조건을 함께 확인하세요. 가격·재고·단종 확정 여부는 문의가 필요합니다.</p>'));
  pages.push(page(ROOT+'/brands','브랜드별 바닥재·벽지 제품 정보','현재 동경바닥재에 공개 등록된 제품을 브랜드별로 비교할 수 있습니다.','<ul class="products">'+sorted.map(g=>'<li>'+a(brandRoute(g.name),brandLabel(g.name)+' 제품 정보')+'<small>'+g.items.length+'개 · '+esc(counted(g.items,p=>p.category).map(x=>x[0]).join(', '))+'</small></li>').join('')+'</ul>'));
  for(const g of sorted) {
    const route=brandRoute(g.name);
    const items=[...g.items].sort((a,b)=>[a.category,a.line,a.code,a.id].join(' ').localeCompare([b.category,b.line,b.code,b.id].join(' '),'ko',{numeric:true}));
    const categories=counted(items,p=>p.category);
    const n=Math.ceil(items.length/LIMIT);
    const table='<h2>등록 자재 종류</h2><table><thead><tr><th>자재</th><th>공개 품목 수</th></tr></thead><tbody>'+categories.map(([c,num])=>'<tr><td>'+esc(c)+'</td><td>'+num+'</td></tr>').join('')+'</tbody></table>';
    const lines=counted(items,p=>p.line).slice(0,20);
    const thickness=counted(items,p=>p.thickness||p.specs?.thickness).slice(0,20);
    const lineHtml=lines.length?'<h2>등록 라인업</h2><p>'+esc(lines.map(([v,c])=>v+' ('+c+'개)').join(' · '))+'</p>':'';
    const thicknessHtml=thickness.length?'<h2>등록된 두께 표기</h2><p>'+esc(thickness.map(([v,c])=>v+' ('+c+'개)').join(' · '))+'</p>':'';
    const pagination='<nav class="pagination" aria-label="목록 페이지">'+Array.from({length:n},(_,i)=>a(route+(i?'/page/'+(i+1):''),String(i+1))).join(' ')+'</nav>';
    for(let i=0;i<n;i++){
      const p=route+(i?'/page/'+(i+1):'');
      const intro=i===0?table+lineHtml+thicknessHtml+'<p>제품별 두께·규격·포장 정보는 상세 페이지에서 확인하세요. 같은 품번이 다른 규격에 존재할 수 있으므로 브랜드와 라인업도 비교하세요.</p>':'';
      const uni=norm(g.name)==='유니';
      pages.push(page(p,brandLabel(g.name)+' 제품·규격 정보'+(i?' ('+(i+1)+'/'+n+')':''),
        brandLabel(g.name)+' 공개 등록 제품 '+items.length+'개: '+categories.map(x=>x[0]).join(', ')+'. 브랜드·품번·규격을 확인할 수 있습니다.',
        a(ROOT+'/brands','전체 브랜드')+'<p>'+a('/materials?'+(uni?'category='+encodeURIComponent('데코타일')+'&':'')+'brand='+encodeURIComponent(g.name),'자재찾기에서 '+g.name+' 검색')+' · '+a(uni?'/samplebooks?bookId=kdf-unideco-2023':'/samplebooks',uni?'KDF 유니데코 2023 카탈로그':'샘플북')+'</p>'+intro+(uni&&i===0?'<p>유니크 루즈레이·클릭·IXPE, 플레이, 베이직, 하우스 등 실제 등록 라인업을 품번으로 확인하세요. 470각·600각·500각과 우드·헤링본 등은 1박스 시공면적이 서로 다릅니다. 카탈로그 부분 견본 및 실제 색상·가격·재고는 상담 후 확인하세요.</p>':'')+'<h2>제품 상세 목록</h2>'+productList(items.slice(i*LIMIT,(i+1)*LIMIT))+pagination));
    }
  }
  return {...buildCasePages(products,cases,pages),groupRoute,brands:sorted.length};
}

export function buildCasePages(products,cases,pages=[]) {
  const byKey=new Map();
  for(const p of products)for(const key of [p.id,...(p._seoAliases||[])]) {
    const k=String(key);
    if(!byKey.has(k))byKey.set(k,new Set());
    byKey.get(k).add(p);
  }
  const byBrand=new Map();
  for(const p of products){const b=normalizeCaseBrand(p.brand);if(b){if(!byBrand.has(b))byBrand.set(b,[]);byBrand.get(b).push(p);}}
  const linkedCases=new Map();
  const visibleCases=[];
  const spaceOf=c=>c.title.match(/병원|약국|아파트|빌라|오피스텔|주택|공장|사무실|헬스장|식당|상가|학원|강당|학교|교회|주거공간|가정집|빌딩/)?.[0]||c.category;
  const locality=c=>[...new Map((c.location||'').split(/\s+/).map(shorten).filter(w=>/^(?:[가-힣]{1,10}(?:시|도|군|구|동|읍|면|리)|[가-힣]+\d+(?:동|가))$/.test(w)||/^(서울|부산|대구|인천|광주|울산|대전|세종|경기|충남|충북|경남|경북|전남|전북|강원|제주|당진|서산|부천|광명|수원|시흥|성남|안양|일산|화성|파주|남양주|용인|수지|강남|마포|서대문|잠실|위례|용산|노원|동대문)$/.test(w)).map(w=>[placeKey(w),w])).values()].join(' ');
  const cards=items=>'<ul class="products">'+items.map(c=>'<li>'+a(c.route,c.title)+(c.summary?'<small>'+esc(c.summary)+'</small>':'')+((c.products||[]).map(p=>'<small>'+a(productPath(p.id),label(p))+'</small>').join(''))+'</li>').join('')+'</ul>';
  for(const c of cases) {
    const photo=safeImage(c.main_image_url);
    if(!c.id||!c.title||!photo)continue;
    const matched=resolveCaseProducts(c,products,{byKey,byBrand});
    const photos=[...new Set([photo,...(Array.isArray(c.image_urls)?c.image_urls.map(safeImage):[])].filter(Boolean))];
    const route=caseRoute(c.id);
    const place=locality(c), space=spaceOf(c), code=String(c.product_code||(matched.length===1?matched[0].code:'')||'').trim();
    const codes=[...new Set(matched.map(p=>p.code).filter(Boolean))];
    let title=regionTitle(place,c.title);
    const digits=code.match(/\d{3,}/)?.[0];
    if(digits&&!title.includes(code)) title=title.replace(new RegExp('(?<![A-Za-z0-9])'+digits+'(?![A-Za-z0-9])'),()=>code);
    if(space&&!title.includes(space))title+=' · '+space;
    for(const product of matched){if(!linkedCases.has(product.id))linkedCases.set(product.id,[]);linkedCases.get(product.id).push({route,title});}
    visibleCases.push({route,title,space,products:matched,summary:[c.material_summary,code&&!title.includes(code)&&!c.material_summary?.includes(code)?code:null].filter(Boolean).join(" · "),place,code});
    const detail=photos.map((src,i)=>'<figure><img src="'+esc(src)+'" alt="'+esc(title)+' 실제 공개 시공 사진 '+(i+1)+'"'+(i?' loading="lazy"':'')+'></figure>').join('')
      +(c.description?'<p>'+esc(c.description)+'</p>':'')
      +(/^\d{4}-\d{2}-\d{2}$/.test(c.constructed_at||'')?'<p>시공일: <time datetime="'+esc(c.constructed_at)+'">'+esc(c.constructed_at)+'</time></p>':'')
      +'<dl>'+[['시공 지역',place],['시공 공간',space],['연결 제품번호',codes.join(' · ')||code]].filter(([,v])=>v).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'
      +(c.material_summary?'<h2>등록된 사용 자재</h2><p>'+esc(c.material_summary)+'</p>':'')
      +(matched.length?'<ul>'+matched.map(p=>'<li>'+a(productPath(p.id),label(p)+' 상세 규격 보기')+'</li>').join('')+'</ul>':'<p>제품 상세 연결이 확인되지 않았습니다. 등록된 사용 자재명을 기준으로 상담해 주세요.</p>')
      +'<p>'+a('/cases?id='+encodeURIComponent(c.id),'원본 시공사례에서 전체 사진 보기')+' · '+a('/estimate','시공 견적문의')+'</p>';
    const description=title+' 현장 사진과 사용 자재를 확인하세요. '+(c.material_summary||'')+' 인테리어 업체는 현장 면적과 제품번호로 자재 공급 및 시공 견적을 문의하실 수 있습니다.';
    const related=cases.filter(x=>x.id&&x.title&&x.id!==c.id&&safeImage(x.main_image_url)&&((place&&place===locality(x))||(space&&space===spaceOf(x))||(code&&code===x.product_code))).slice(0,5);
    const links=related.length?'<h2>같은 지역·공간 또는 제품의 다른 현장</h2>'+cards(related.map(x=>({route:caseRoute(x.id),title:regionTitle(locality(x),x.title)}))):'';
    pages.push(page(route,title,description,detail+links+'<p>'+a(ROOT+'/cases','지역·제품번호·공간으로 시공사례 찾기')+'</p>','',{image:photos,...(place?{spatialCoverage:{'@type':'Place',name:place}}:{}),keywords:[space,...codes,code].filter(Boolean)}));
  }
  const search='<label>지역·제품번호·시공 공간 검색 <input type="search" id="findCase" placeholder="서울 사무실, 성내동, 하남" style="font:inherit;padding:10px;max-width:100%"></label><p id="found" role="status">전체 '+visibleCases.length+'건</p>';
  const filter='<script>const input=document.querySelector("#findCase"),rows=[...document.querySelectorAll("main .products li")],clean=s=>s.toLowerCase().replace(/[^가-힣a-z0-9]/g,"");input.oninput=()=>{const terms=input.value.toLowerCase().split(/\\s+/).map(clean);let n=0;for(const row of rows){const t=clean(row.textContent);row.hidden=!terms.every(w=>t.includes(w));row.style.display=row.hidden?"none":"";if(!row.hidden)n++}document.querySelector("#found").textContent=n?n+"건":"검색 결과가 없습니다. 지역명이나 품번만 입력해 보세요."}</script>';
  pages.push(page(ROOT+'/cases','지역별 바닥재 시공사례와 제품번호','병원·공장·사무실·상가·주택 등 공간별 시공 사진과 사용 자재를 찾아보세요.',search+cards(visibleCases)+'<p>'+a('/cases','시공사례 전체 보기')+'</p>',filter));
  return {pages,linkedCases,visibleCases:visibleCases.length,matchedCases:visibleCases.filter(c=>c.products.length).length};
}
export function addKnowledgeUtilities(pages) {
  const buttons='<ul class="products">'+[['데코타일 박스 수량','decotile'],['장판 롤 재단 길이','vinyl'],['벽지 폭수·롤수','wallpaper'],['화물 중량·운임 확인','freight']].map(([l,s])=>'<li>'+a(ROOT+'/calculators/'+s,l)+'</li>').join('')+'</ul>';
  pages.push(page(ROOT+'/calculators','자재 수량 계산기','실측 규격과 여유율로 주문 전 필요한 자재 수량을 예상합니다.',buttons));
  const field=(name,label,v,min='0')=>'<label>'+label+'<input name="'+name+'" type="number" min="'+min+'" step="any" value="'+v+'" required></label>';
  const forms=[
    ['decotile','데코타일 박스 수량 계산기','바닥 평수 × 3.305785 × (1 + 여유율) ÷ 박스당 면적을 올림합니다. 제품마다 포장 면적이 다르므로 제품 상세의 포장 규격을 확인하세요.',field('area','시공 평수 (평)',30,'0.01')+field('box','박스당 면적 (㎡)',3.3,'0.01')+field('waste','여유율 (%)',5)],
    ['vinyl','장판 롤 재단 길이 계산기','직사각형 한 공간 기준으로 롤 폭으로 나눈 줄 수를 올림하고 한 줄의 재단 길이를 곱합니다. 방향·패턴 맞춤·문틀 및 여러 방은 별도 실측하세요.',field('length','방 길이 (m)',5,'0.01')+field('width','방 폭 (m)',4,'0.01')+field('roll','장판 롤 폭 (m)',1.83,'0.01')+field('trim','한 줄 양끝 여유 합계 (cm)',10)],
    ['wallpaper','벽지 폭수·롤수 계산기','벽별 길이를 폭으로 나누어 각각 올림합니다. 재단 길이는 천장 높이와 위아래 여유, 일자 무늬 반복을 고려합니다. 천장 제외·문창 포함·자투리 재사용 제외입니다.','<label>벽별 길이 (m, 쉼표로 구분)<input name="walls" value="4, 5, 4, 5" required></label>'+field('width','벽지 폭 (m)',1.06,'0.001')+field('length','롤 길이 (m)',15.6,'0.001')+field('height','천장 높이 (m)',2.3,'0.001')+field('trim','위아래 여유 합계 (cm)',10)+field('repeat','일자 무늬 반복 (cm)',0)+field('spare','추가 여유율 (%)',0)],
    ['freight','화물 중량·운임 확인 계산기','박스 수와 제품 1박스 실측 중량에 포장 중량을 더합니다. 운송사 확정 운임은 거리·부피·터미널·배송조건에 따라 달라집니다. 아래 금액은 실제 견적을 입력하는 칸이며 자동 운임표가 아닙니다.',field('boxes','박스 수',10,'1')+field('kg','1박스 중량 (kg)',20,'0.01')+field('pack','추가 포장 중량 (kg)',0)+field('quote','운송사에서 받은 전체 운임 (원, 미확인 0)',0)]
  ];
  for(const [slug,title,desc,fields] of forms)pages.push(page(ROOT+'/calculators/'+slug,title,desc,
    '<form id="calculator" data-type="'+slug+'"><div class="fields">'+fields+'</div><button type="submit">계산하기</button><output id="answer" aria-live="polite">입력값을 확인한 후 계산하세요.</output></form><noscript>계산 기능에는 JavaScript가 필요합니다. 위 산식을 직접 사용할 수도 있습니다.</noscript><p>'+a('/estimate','실제 납품·시공 견적 문의')+'</p>'+buttons,
    '<script type="module" src="/knowledge-assets/calculators.mjs"></script>'));
  pages.push(page(ROOT+'/lookup','단종·대체 자재 품번 확인','현재 공개 등록 상품을 정확한 품번으로 조회하고 같은 종류의 비교 후보를 확인할 수 있습니다. 미등록·비활성 상태만으로 제조사 단종을 판단하지 않습니다.',
    '<form id="lookup"><div class="fields"><label>품번<input name="code" required maxlength="100" placeholder="예: 제품번호"></label><label>브랜드 (선택)<input name="brand" maxlength="100"></label></div><button>품번 확인</button><output id="lookup-status" aria-live="polite">품번을 입력하세요.</output></form><div id="matches"></div><h2>대체 자재 확인 절차</h2><ol><li>기존 브랜드·품번·규격 확인</li><li>제조사 또는 동경바닥재에 생산·재고 여부 확인</li><li>두께, 색상, 규격과 시공 방식 비교</li></ol><p>비교 후보는 제조사 공식 대체품이 아닙니다. 같은 품번·비슷한 규격도 현장 호환성을 보장하지 않습니다.</p><p>'+a('/estimate','단종·대체 자재 상담')+' · '+a('/materials','자재 전체 검색')+'</p>',
    '<script type="module" src="/knowledge-assets/lookup.mjs"></script>'));
}
export function writeKnowledge(root,dist,products,cases) {
  const out=buildKnowledge(products,cases);
  addKnowledgeUtilities(out.pages);
  const routes=new Set();
  for(const p of out.pages) {
    if(routes.has(p.route)||!/^\/knowledge(?:\/[a-z0-9-]+)*$/.test(p.route))throw Error('Invalid/duplicate knowledge route '+p.route);
    routes.add(p.route);
    const target=path.join(dist,p.route.slice(1)+'.html');
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,p.html);
  }
  const assets=path.join(dist,'knowledge-assets');
  fs.mkdirSync(assets,{recursive:true});
  for(const file of ['knowledge.css','calculators.mjs','lookup.mjs'])fs.copyFileSync(path.join(root,'public/knowledge-assets',file),path.join(assets,file));
  fs.copyFileSync(path.join(root,'src/data/wallpaper.js'),path.join(assets,'wallpaper.mjs'));
  fs.copyFileSync(path.join(root,'src/utils/guideQuantity.mjs'),path.join(assets,'guideQuantity.mjs'));
  const publicRows=products.map(p=>({id:p.id,brand:p.brand,category:p.category,line:p.line,code:p.code,name:p.name,size:p.specs?.size||p.size_text,thickness:p.thickness||p.specs?.thickness}));
  fs.writeFileSync(path.join(assets,'products.json'),JSON.stringify(publicRows));
  const manifest={routes:[...routes],brands:out.brands,visibleCases:out.visibleCases,matchedCases:out.matchedCases};
  fs.writeFileSync(path.join(root,'.seo-build/knowledge-routes.json'),JSON.stringify(manifest));
  console.log('[Knowledge]',JSON.stringify(manifest));
  return out;
}
