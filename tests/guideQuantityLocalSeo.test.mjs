import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTileQuantity, calculateTileMaterialCost, calculateWallpaperQuantity } from '../src/utils/guideQuantity.mjs';
import { HOME_JSON_LD, HOME_SEO_TITLE } from '../src/data/localBusinessSeo.js';
import { COMPANY_CONFIG } from '../src/data/companyConfig.js';
import { GUIDE_ARTICLES } from '../src/data/guideData.js';
import { sampleBooks } from '../src/data/samplebooks.db.js';
import { KCC_CATALOG_LINKS } from '../src/data/buyingGuides.js';

test('20 pyeong 5% waste: packaging differences are retained', () => {
  assert.equal(calculateTileQuantity(20, 3.34, 5).boxes, 21);
  assert.equal(calculateTileQuantity(20, 3.24, 5).boxes, 22);
  assert.equal(calculateTileQuantity(70, 3.34, 10).boxes, 77);
  assert.equal(calculateTileQuantity('', 3.34, 5), null);
  assert.equal(calculateTileQuantity(20, 0, 5), null);
  assert.equal(calculateTileQuantity(20, 3.34, -1), null);
});
test('wallpaper estimates account for full strips per roll', () => {
  assert.deepEqual(calculateWallpaperQuantity(14, 1.06, 15.6, 2.4), {strips:14,stripsPerRoll:6,rolls:3});
  assert.deepEqual(calculateWallpaperQuantity(14, .53, 12.5, 2.4), {strips:27,stripsPerRoll:5,rolls:6});
  assert.equal(calculateWallpaperQuantity(14, 1.06, 15.6, 16), null);
  assert.equal(calculateWallpaperQuantity(14, '', 15.6, 2.4), null);
  assert.equal(GUIDE_ARTICLES['wallpaper-quantity'].calculatorType, 'wallpaper-quantity');
});
test('canonical business identity agrees with published company information', () => {
  assert.equal(HOME_JSON_LD.telephone, COMPANY_CONFIG.phone);
  assert.equal(HOME_JSON_LD.legalName, COMPANY_CONFIG.companyName);
  assert.ok(COMPANY_CONFIG.address.includes(HOME_JSON_LD.address.streetAddress));
  assert.match(HOME_SEO_TITLE, /하남/);
  assert.equal(HOME_JSON_LD.openingHoursSpecification[1].closes, '12:00');
  assert.ok(!HOME_JSON_LD.aggregateRating && !HOME_JSON_LD.priceRange);
});

test('Naver quantity landing page uses actual package examples and optional user-entered cost', () => {
  for (const [area, expected] of [[3.34,[11,21,32]], [3.24,[11,22,33]], [2.51,[14,28,42]]]) {
    assert.deepEqual([10,20,30].map(p => calculateTileQuantity(p, area, 5).boxes), expected);
  }
  assert.equal(calculateTileMaterialCost(21, "25000"), 525000);
  assert.equal(calculateTileMaterialCost(21, ""), null);
  assert.equal(calculateTileMaterialCost(21, "0"), null);
  assert.equal(calculateTileMaterialCost(21, "1.5"), null);
  assert.equal(calculateTileMaterialCost(null, 25000), null);
  assert.equal(calculateTileMaterialCost(Number.MAX_SAFE_INTEGER, 2), null);
});
test('Naver focus guides preserve canonical slugs and valid catalog and guide links', () => {
  const ids = new Set(sampleBooks.map(b => b.id));
  for (const [label, link] of KCC_CATALOG_LINKS) {
    assert.ok(label.includes("KCC"));
    assert.ok(ids.has(new URL(link, "https://dkfloor.co.kr").searchParams.get("bookId")));
  }
  for (const slug of ["decotile-quantity", "vinyl-thickness", "pet-flooring", "apartment-flooring", "kcc-flooring-catalogs", "commercial-flooring", "flooring-types"]) {
    const g = GUIDE_ARTICLES[slug];
    assert.equal(g.slug, slug);
    assert.ok(g.metaTitle && g.metaDescription);
    assert.ok(g.links.some(([, link]) => link === "/estimate/request"));
    if (g.comparisonTable) assert.ok(g.comparisonTable.rows.every(row => row.length === g.comparisonTable.headers.length));
    for (const [, link] of g.links) {
      const url = new URL(link, "https://dkfloor.co.kr");
      if (url.pathname.startsWith("/guide/")) assert.ok(GUIDE_ARTICLES[url.pathname.slice(7)], link);
      if (url.searchParams.has("bookId")) assert.ok(ids.has(url.searchParams.get("bookId")), link);
    }
  }
  assert.equal(GUIDE_ARTICLES["decotile-quantity"].calculatorType, "decotile-quantity");
  assert.match(GUIDE_ARTICLES["kcc-flooring-catalogs"].sections[0].content, /개별 카탈로그가 없습니다/);
});
