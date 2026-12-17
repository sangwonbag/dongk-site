import test from 'node:test';
import { makeProductIndex, renderProductIndex, productPath, productIndexCategory } from '../scripts/lib/productIndex.mjs';
import assert from 'node:assert/strict';
import { createProductMeta, htmlEscape, productOutputPath, renderPageHtml, serializeJsonLd } from '../scripts/lib/seoHtml.mjs';

const base = `<!doctype html><html><head><title>홈</title>
<meta name="description" content="홈 설명"><meta name="robots" content="index, follow">
<link href="https://dkfloor.co.kr/" rel="canonical"><meta property="og:title" content="홈">
<script type="application/ld+json">{"@type":"LocalBusiness"}</script>
<script type="module" src="/assets/app.js"></script></head><body><div id="root"></div></body></html>`;
const product = {
  id: 'yuseong-fineo-unique-fsu6101', name: '유성 피네오 유니크타일 Pietro Stone FSU6101',
  brand: '유성', category: '데코타일', line: '피네오 유니크타일', code: 'FSU6101',
  thickness: '3T', unit: '박스', specs: { size: '600 × 600mm', packing: '9매 / 3.24㎡' },
  thumbnail: '/images/FSU6101.jpg', price: 0, price_status: 'inquiry', description: '공식 제품 설명',
};

test('Fineo product HTML has its own canonical, code, H1, specs and matching WebPage JSON-LD without invalid product rich result', () => {
  const meta = createProductMeta(product);
  const html = renderPageHtml(base, meta);
  assert.equal(meta.canonical, 'https://dkfloor.co.kr/materials/yuseong-fineo-unique-fsu6101');
  assert.match(html, /<h1>유성 피네오 유니크타일 Pietro Stone FSU6101<\/h1>/);
  assert.match(html, /600 × 600mm/);
  assert.match(html, /9매 \/ 3.24㎡/);
  assert.equal(meta.jsonLd[0].about.identifier, 'FSU6101');
  assert.equal(meta.jsonLd[0].url, meta.canonical);
  assert.equal(meta.jsonLd[0]['@type'], 'WebPage');
  assert.equal(meta.jsonLd[0].offers, undefined);
  assert.doesNotMatch(html, /"price"|"offers"/);
});

test('home metadata is replaced once; application script is preserved', () => {
  const html = renderPageHtml(base, createProductMeta(product));
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.equal((html.match(/name="robots"/g) || []).length, 1);
  assert.equal((html.match(/<title>/g) || []).length, 1);
  assert.equal((html.match(/property="og:title"/g) || []).length, 1);
  assert.match(html, /src="\/assets\/app.js"/);
  assert.doesNotMatch(html, /LocalBusiness/);
});

test('untrusted DB text cannot close JSON-LD script or inject HTML', () => {
  const attack = '</script><script>alert(1)</script> & "';
  const html = renderPageHtml(base, createProductMeta({ ...product, name: attack, description: attack }));
  assert.doesNotMatch(html, /<script>alert/);
  const json = html.match(/<script type="application\/ld\+json" data-seo="json-ld">([\s\S]*?)<\/script>/)[1];
  assert.match(json, /\\u003c/);
  assert.ok(JSON.parse(json)[0].name.includes(attack));
  assert.equal(JSON.parse(serializeJsonLd({ value: '\u2028<>&\u2029' })).value, '\u2028<>&\u2029');
  assert.equal(htmlEscape(0), '0');
});

test('replacement strings containing dollar syntax remain literal user text', () => {
  const html = renderPageHtml(base, createProductMeta({ ...product, name: '$& $` product' }));
  assert.match(html, /\$&amp; \$` product/);
  assert.equal((html.match(/<\/head>/g) || []).length, 1);
});

test('private routes retain noindex and no Product data', () => {
  const html = renderPageHtml(base, { title: '주문 내역', noindex: true });
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(html, /"@type":"Product"/);
  assert.equal((html.match(/rel="canonical"/g) || []).length, 0);
});

test('route output rejects traversal, encoded separators and oversized paths', () => {
  for (const key of ['../admin', '..', '.', 'x/y', 'x\\y', '%2e%2e', 'x%2fy', 'x\0y', 'x'.repeat(241)]) {
    assert.throws(() => productOutputPath('/tmp/dist', key));
  }
  assert.equal(productOutputPath('/tmp/dist', '유성-FSU6101'), '/tmp/dist/materials/유성-FSU6101/index.html');
});

test('unsafe image schemes fail rendering instead of becoming a public image tag', () => {
  for (const thumbnail of ['javascript:alert(1)', 'data:text/html,hello']) {
    assert.throws(() => createProductMeta({ ...product, thumbnail }));
  }
});

test('public product index links all canonical products across distinct paginated pages; no price or aliases', () => {
  const items = Array.from({length:205},(_,i)=>({id:'상품-'+i,name:'상품 <'+i+'>',code:'X'+i,category:'데코타일',brand:'KCC',price:100,_seoAliases:['private-alias']}));
  const pages=makeProductIndex(items);
  assert.equal(pages.length,4);
  assert.deepEqual(pages.slice(1).map(p=>p.items.length),[100,100,5]);
  const all=pages.slice(1).map(renderProductIndex).join('');
  for(const item of items) assert.equal(all.split('href="'+htmlEscape(productPath(item.id))+'"').length,2);
  assert.doesNotMatch(all,/private-alias|"price"|상품 </);
  assert.match(renderProductIndex(pages[0]),/href="\/product-index\/decotile"/);
  assert.equal(productIndexCategory('디럭스타일').path,'/product-index/decotile');
  assert.match(all,/rel="canonical" href="https:\/\/dkfloor.co.kr\/product-index\/decotile\/page\/2"/);
  assert.throws(()=>makeProductIndex([items[0],items[0]]),/Duplicate/);
});

import { databaseFingerprint } from '../scripts/lib/seoCatalogFingerprint.mjs';
import { productGuideLinks } from '../src/utils/productGuideLinks.mjs';

test('database freshness detects additions, edits, hides, deleted rows and brand/category changes without requiring updated_at to change', () => {
  const row = {id: 1, slug:'test', name:'한글: 제품', description:'줄\n바꿈', is_active:true,
    updated_at:'2026-12-17T08:00:00.123456Z', brands:{id: 1,name:'KCC',is_active:true},
    categories:{id: 2,name:'데코타일',is_active:true}};
  const other = {...row,id:2};
  assert.equal(databaseFingerprint([row,other]),databaseFingerprint([other,row]));
  for (const edited of [{...row, name:''}, {...row,is_active:false}, {...row,brands:{...row.brands,name:'LX'}}, {...row,categories:{...row.categories,is_active:false}}]) {
    assert.notEqual(databaseFingerprint([row]),databaseFingerprint([edited]));
  }
  assert.notEqual(databaseFingerprint([row]),databaseFingerprint([row,other]));
  assert.notEqual(databaseFingerprint([row]),databaseFingerprint([]));
  assert.equal(databaseFingerprint([row]),databaseFingerprint([{...row,updated_at:'2026-12-17T08:00:00.123Z'}]));
});

test('fallback is an index-safe SPA and material HTML links real category guides', () => {
  const fallback = renderPageHtml(base,{noindex:true,title:'페이지 확인 중'});
  assert.match(fallback,/name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(fallback,/rel="canonical"/);
  assert.match(fallback,/src="\/assets\/app.js"/);
  const html = renderPageHtml(base,createProductMeta(product));
  assert.match(html,/href="\/guide\/decotile-quantity"/);
  assert.ok(productGuideLinks('실크벽지').some(([,href])=>href==='/guide/wallpaper-quantity'));
  assert.ok(productGuideLinks('강마루').some(([,href])=>href==='/guide/wood-floor-comparison'));
});
