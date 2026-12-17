import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTileQuantity, calculateWallpaperQuantity } from '../src/utils/guideQuantity.mjs';
import { HOME_JSON_LD, HOME_SEO_TITLE } from '../src/data/localBusinessSeo.js';
import { COMPANY_CONFIG } from '../src/data/companyConfig.js';
import { GUIDE_ARTICLES } from '../src/data/guideData.js';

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
