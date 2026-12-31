import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_ARTICLES } from '../src/data/guideData.js';
import { GUIDE_SHORTCUTS, guideMeta, guideIndexMeta } from '../src/data/guideSeo.mjs';
import { comparePacks, packInquiry, calculatorInquiry, calculatorPresets } from '../src/data/guidePacks.mjs';
import { quoteProductSeo } from '../src/data/quoteSearchSeo.mjs';
import { buildInquiryRow } from '../src/utils/inquiryInbox.js';
import { quotePayloadItems, seedQuoteItems } from '../src/utils/quickOrder.mjs';
import { guideQuote, afterMeasurementChange } from '../src/utils/quoteHandoff.mjs';
import { renderPageHtml } from '../scripts/lib/seoHtml.mjs';
const articles = Object.values(GUIDE_ARTICLES);
const office = GUIDE_ARTICLES['commercial-flooring'];
test('all guide URLs have a unique title, matching breadcrumb, canonical and readable metadata', () => {
  const hub = guideIndexMeta(articles);
  const listed = hub.jsonLd.mainEntity.itemListElement.map(i=>i.url);
  assert.deepEqual(listed, articles.map(g=>guideMeta(g).canonical));
  assert.equal(new Set(articles.map(g=>g.metaTitle)).size, articles.length);
  for (const [,slug] of GUIDE_SHORTCUTS) assert.ok(GUIDE_ARTICLES[slug]);
  for (const g of articles) {
    const meta = guideMeta(g);
    const html = renderPageHtml('<html><head></head><body><div id="root"></div></body></html>', meta);
    const json = JSON.parse(html.match(/data-seo="json-ld">([^<]+)</)[1]);
    const [article, breadcrumb] = json['@graph'];
    assert.equal(article.headline, g.title);
    assert.equal(article.mainEntityOfPage, meta.canonical);
    assert.equal(breadcrumb.itemListElement.at(-1).item, meta.canonical);
    assert.equal(article.dateModified, g.updated);
    assert.equal(meta.ogType, 'article');
    for (const [,to] of g.links || []) {
      if (to.startsWith('/guide/')) assert.ok(GUIDE_ARTICLES[to.slice(7)]);
    }
    assert.ok(guideQuote(g.slug, g.quoteTopic || g.title).requestMemo);
  }
});
test('same tile dimensions can require different quantities, and product URLs have matching SEO', () => {
  const rows = comparePacks(office.packCodes);
  assert.deepEqual(rows.map(r=>r.quantity),[22,33,28,21]);
  assert.equal(rows[0].size,rows[1].size);
  for (const row of comparePacks(GUIDE_ARTICLES['kcc-senselay'].packCodes).concat(rows)) {
    assert.ok(quoteProductSeo(row.id).title.includes(row.code));
    assert.ok(quoteProductSeo(row.id).description.includes(String(row.coverage)));
    assert.equal(decodeURIComponent(row.path), '/materials/'+row.id);
  }
});
test('example and invalid areas never supply a real order or assumed 20-pyeong request', () => {
  const [row]=comparePacks(office.packCodes);
  for (const invalid of ['', -1, 0, '20평', 1001, Infinity]) {
    const state=packInquiry(row,invalid,office.quoteTopic);
    assert.equal(state.quoteItems,undefined);
    assert.equal(state.areaPyeong,undefined);
    assert.ok(state.requestMemo.includes(row.code));
    assert.doesNotMatch(state.requestMemo,/20평|22박스/);
    assert.equal(comparePacks(office.packCodes,invalid)[0].quantity,null);
  }
});
test('a typed area carries only the chosen SKU into the existing inquiry service', () => {
  const row=comparePacks(office.packCodes,35)[0];
  const state=packInquiry(row,'35',office.quoteTopic);
  const items=seedQuoteItems(state,[{id:'unrelated'}]);
  const {request_details:d}=buildInquiryRow({
    selected_items:quotePayloadItems(items), area_pyeong:state.areaPyeong, request_memo:state.requestMemo
  });
  assert.equal(d.selected_items.length,1);
  assert.equal(d.selected_items[0].code,'30192M');
  assert.equal(d.selected_items[0].quantity,38);
  assert.equal(d.selected_items[0].unit,'BOX');
  assert.equal(d.selected_items[0].price,undefined);
  assert.equal(d.area_pyeong,35);
  assert.match(d.request_memo,/사무실 데코타일.*30192M.*35평.*38박스/);
  assert.doesNotMatch(afterMeasurementChange(state,state.requestMemo),/38박스/);
});

test('only deliberate SKU choices carry a product, respecting the entered waste rate', () => {
  const selected=calculatorPresets.find(p=>p.code==='B0157M');
  const request=calculatorInquiry('20','2.16','10',selected,{});
  assert.equal(request.quoteItems[0].quantity,34);
  assert.equal(request.quoteItems[0].code,'B0157M');
  assert.match(request.requestMemo,/10%/);
  assert.equal(calculatorInquiry('20','2.16','10',null,{}).quoteItems,undefined);
  assert.equal(calculatorInquiry('20','3.24','10',selected,{}).quoteItems,undefined);
  assert.equal(calculatorInquiry('','2.16','10',selected,{}).quoteItems,undefined);
  assert.match(calculatorInquiry('','2.16','10',selected,{}).requestMemo,/B0157M/);
});
