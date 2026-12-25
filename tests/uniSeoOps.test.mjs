import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { buildSeoCatalog,seoDatabaseFingerprint,seoPublicCaseFingerprint,createSeoStatus } from '../scripts/lib/seoCatalog.mjs';
import { createProductMeta } from '../scripts/lib/seoHtml.mjs';
import { buildKnowledge,brandRoute,caseRoute,resolveCaseProducts } from '../scripts/lib/knowledgePages.mjs';
const manifest=JSON.parse(readFileSync(new URL('../public/images/catalog/uni/manifest.json',import.meta.url),'utf8')).products;
test('all 116 exact Uni product records include verified line, area, packing, public image, title and stable canonical',()=>{
  const db=manifest.map((p,i)=>({id:800000+i,slug:'데코타일-유니-'+p.code.replace(/\s+/g,'').toLowerCase(),product_code:p.code,name:'유니데코 '+p.line+' '+p.shape+' '+p.code,thickness:p.thickness+'T',size_text:p.width+'×'+p.length+'mm',unit:'BOX',brands:{id:24,name:'유니',is_active:true},categories:{id:1,name:'데코타일',is_active:true},is_active:true,image_url:'https://raw.githubusercontent.com/sangwonbag/dongk-site/'+'a'.repeat(40)+'/public/images/catalog/uni/'+p.file}));
  const products=buildSeoCatalog({localProducts:[],databaseRows:db});
  assert.equal(products.length,116);
  for(const p of manifest){
    const x=products.find(x=>x.code===p.code),meta=createProductMeta(x);
    assert.equal(x.line,p.line);assert.equal(x.specs.area,p.area.toFixed(2)+'㎡');assert.equal(x.specs.packing,p.packing+'장 / BOX');assert.equal(x.thumbnail,'/images/catalog/uni/'+p.file);
    assert.ok(meta.title.includes('KDF 유니데코')&&meta.title.includes(p.code));
    assert.ok(meta.description.includes(x.specs.area)&&meta.description.includes(x.specs.packing));
    assert.ok(meta.contentHtml.includes('/samplebooks?bookId=kdf-unideco-2023'));
    assert.ok(meta.canonical.endsWith(encodeURIComponent(x.id)));
    assert.ok(meta.jsonLd.every(x=>x['@type']!=='Product'));
    assert.equal(meta.jsonLd[0].about.identifier,p.code);
  }
  const brand=buildKnowledge(products,[]).pages.find(p=>p.route===brandRoute('유니'));
  assert.match(brand.html,/KDF 유니데코 데코타일 제품·규격 정보/);
  assert.match(brand.html,/samplebooks\?bookId=kdf-unideco-2023/);
  assert.equal(brandRoute('유니'),'/knowledge/brands/b-356eba741f692920');
});
test('exact multi-SKU links never accept ambiguous same brand, cross brand or bare codes; preserve FK',()=>{
  const items=[{id:'lx-6555',brand:'LX하우시스',name:'클레이 콘크리트',code:'DET6555',_seoAliases:['123']},{id:'lx-6556',brand:'LX하우시스',name:'클레이 콘크리트',code:'DET6556'},{id:'rogue',brand:'동신',code:'DET6556',name:'other'}];
  const c={id:'108',title:'서산 LX DET6555·DET6556 데코타일 시공',category:'상업공간',location:'충남 서산시',material_summary:'LX 에코노플러스 DET6555 · 600×600mm, LX 에코노플러스 DET6556 · 600×600mm',main_image_url:'/images/case.jpg',image_urls:['/images/case.jpg','/images/case2.jpg','https://evil.test/images/private.jpg','/images/case3.jpg?token=secret'],description:'공개 현장 설명',constructed_at:'2026-12-08'};
  assert.deepEqual(resolveCaseProducts(c,items).map(p=>p.id),['lx-6555','lx-6556']);
  const k=buildKnowledge(items,[c]);assert.equal(k.matchedCases,1);assert.equal(k.linkedCases.size,2);
  const html=k.pages.find(x=>x.route===caseRoute(108)).html;assert.match(html,/\/materials\/lx-6555/);assert.match(html,/\/materials\/lx-6556/);assert.match(html,/case2.jpg/);assert.doesNotMatch(html,/evil.test|token=secret|\/materials\/rogue/);assert.match(html,/2026-12-08/);
  assert.equal(resolveCaseProducts({...c,product_id:'unresolved'},items).length,0);
  assert.deepEqual(resolveCaseProducts({...c,product_id:'123',material_summary:'LX DET6556'},items).map(p=>p.id),['lx-6555']);
  assert.deepEqual(resolveCaseProducts({...c,title:'미확인',material_summary:'DET6556'},items),[]);
  assert.deepEqual(resolveCaseProducts(c,[...items,{...items[1],id:'ambiguous'}]).map(p=>p.id),['lx-6555']);
});
test('fingerprint changes with public content or case image order; status exposes only digest and aggregate counts',()=>{
  const a={id:1,slug:'a',name:'a',is_active:true};
  const b={...a,name:'b'};
  assert.notEqual(seoDatabaseFingerprint([a]),seoDatabaseFingerprint([b]));
  const x={id:'1',title:'c',image_urls:['/images/1.jpg','/images/2.jpg']};
  const y={...x,image_urls:[...x.image_urls].reverse()};
  assert.notEqual(seoPublicCaseFingerprint([x]),seoPublicCaseFingerprint([y]));
  const status=createSeoStatus({schemaVersion:2,sourceCommit:'a'.repeat(40),generatedAt:'2026-12-25T00:00:00.000Z',mode:'live',databaseRowCount:1,publicProductCount:1,databaseFingerprint:seoDatabaseFingerprint([a]),catalogHash:'b'.repeat(64),products:[a]},[x]);
  assert.equal(status.publishedCaseCount,1);assert.match(status.publicCaseFingerprint,/^[a-f0-9]{64}$/);
  assert.ok(!('products' in status)&&!('cases' in status));assert.doesNotMatch(JSON.stringify(status),/images\/1.jpg/);
});

test('exact adjacent repeated SEO words only; SKU suffixes remain literal',()=>{
 const p={id:'x',brand:'동화',category:'마루',line:'돌체 브라운',name:'돌체 브라운 돌체 브라운',code:'X-2'};
 const m=createProductMeta(p);assert.match(m.title,/돌체 브라운 X-2/);assert.doesNotMatch(m.title,/돌체 브라운 돌체 브라운/);
 const q=createProductMeta({id:'x2',brand:'LX',category:'데코타일',name:'LX LX DET6555',code:'DET6555'});assert.match(q.title,/LX DET6555/);assert.doesNotMatch(q.title,/LX LX/);
});
