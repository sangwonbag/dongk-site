import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUniCatalogSpec, enrichUniCatalogProduct } from '../src/utils/uniCatalogSpecs.js';
const source = JSON.parse(readFileSync(new URL('../public/images/catalog/uni/manifest.json', import.meta.url), 'utf8'));
test('all 116 Uni Deco products retain literal catalogue pack counts and box areas', () => {
  assert.equal(source.products.length, 116);
  for (const row of source.products) {
    const product = {brand: '유니', code: row.code, price: 0};
    const spec = getUniCatalogSpec(product);
    assert.equal(spec.pcs, row.packing);
    assert.equal(spec.squareMeters, row.area);
    assert.equal(spec.size, `${row.width}×${row.length}mm`);
    assert.equal(spec.thickness, `${row.thickness}T`);
    const result = enrichUniCatalogProduct(product);
    assert.equal(result.specs.area, `${row.area.toFixed(2)}㎡`);
    assert.equal(result.unit, 'BOX');
    assert.equal(result.price, 0);
  }
});
test('no other brand or unknown Uni Deco code is modified', () => {
  for (const product of [{brand:'KCC',code:'KWP 8745'}, {brand:'유니',code:'UNKNOWN'}, {brand:'동신',code:'KMU 3212'}]) {
    assert.equal(getUniCatalogSpec(product),null);
    assert.equal(enrichUniCatalogProduct(product),product);
  }
});
