import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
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
  assert.equal(productOutputPath('/tmp/dist', '유성-FSU6101'), resolve('/tmp/dist', 'materials', '유성-FSU6101', 'index.html'));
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

test('SPA initial paint uses a scoped loading shell while preserving indexable snapshot and application script', () => {
  const html = renderPageHtml(base, { title: '홈', canonical: 'https://dkfloor.co.kr/', contentHtml: '<main><h1>동경바닥재</h1><a href="/materials">자재찾기</a></main>' });
  assert.match(html, /html\[data-dk-boot="pending"\] #dk-prerender-content\s*\{\s*display: none/);
  assert.match(html, /html\[data-dk-boot="pending"\] #dk-boot-shell\s*\{\s*display: grid/);
  assert.match(html, /#dk-boot-shell\s*\{\s*display: none/);
  assert.match(html, /<div id="root">\s*<div id="dk-boot-shell">/);
  assert.match(html, /<div id="dk-prerender-content"><main><h1>동경바닥재<\/h1>/);
  assert.match(html, /src="\/assets\/app.js"/);
  assert.ok(html.indexOf('id="dk-boot-script"') < html.indexOf('</head>'));
  assert.doesNotMatch(html, /userAgent|Googlebot|navigator\.userAgent/);
  const privateHtml = renderPageHtml(base, { title: '로그인', noindex: true });
  assert.match(privateHtml, /id="dk-boot-shell"/);
  assert.match(privateHtml, /name="robots" content="noindex, nofollow"/);
});

test('boot script switches to recovery only if the temporary shell has not been replaced', () => {
  const html = renderPageHtml(base, { title: '홈' });
  const script = html.match(/<script id="dk-boot-script">([\s\S]*?)<\/script>/)[1];
  function setup(hasShell = true) {
    let state, timeout, error, click, reloads = 0;
    const document = {
      documentElement: {
        setAttribute(name, value) { assert.equal(name, 'data-dk-boot'); state = value; },
        removeAttribute(name) { assert.equal(name, 'data-dk-boot'); state = undefined; },
      },
      getElementById(id) { return id === 'dk-boot-shell' && hasShell ? {} : null; },
      addEventListener(name, handler) { if (name === 'click') click = handler; },
    };
    const window = {
      setTimeout(fn, ms) { assert.equal(ms, 10000); timeout = fn; },
      addEventListener(name, handler, capture) { assert.equal(name, 'error'); assert.equal(capture, true); error = handler; },
      location: { reload() { reloads++; } },
    };
    runInNewContext(script, { document, window });
    return { state: () => state, timeout, error, click, reloads: () => reloads };
  }
  const pending = setup();
  assert.equal(pending.state(), 'pending');
  pending.error({ target: { tagName: 'IMG' } });
  assert.equal(pending.state(), 'pending');
  pending.timeout();
  assert.equal(pending.state(), 'slow');
  pending.click({ target: { id: 'dk-boot-retry' } });
  assert.equal(pending.reloads(), 1);
  const failed = setup();
  failed.error({ target: { tagName: 'SCRIPT', type: 'module' } });
  assert.equal(failed.state(), 'slow');
  const mounted = setup(false);
  mounted.timeout();
  assert.equal(mounted.state(), undefined);
  assert.equal(mounted.reloads(), 0);
});
