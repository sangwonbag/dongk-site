import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { isImportedCatalogProduct, importedProductFacts, mapImportedProductRow } from '../src/utils/importedCatalog.mjs';
import { formatProductTitle, getKccLineup, getProductUnit, normalizeProductDetails } from '../src/utils/brandUtils.js';
import { getProductImageCandidates, getAllProductImages } from '../src/utils/productImageResolver.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const row = (overrides = {}) => ({
  id: 106185, slug: 'erp-product-000918', name: 'KCC우드/5101', product_code: '5101',
  brands: { name: 'KCC' }, categories: { name: '데코타일' }, unit: '평',
  price: null, sale_price: 0, thickness: null, size_text: null, image_url: null,
  is_active: true, ...overrides,
});
const absentClaims = /센스타일 프로|동신포리마|Art Tile|HB마크|환경부 인증|내마모성|생활 방수|가상 공간|시뮬레이션/;

test('ERP display rules apply to imported slug identities and leave ordinary catalog identities alone', () => {
  assert.equal(isImportedCatalogProduct(row()), true);
  assert.equal(isImportedCatalogProduct({ id: 'erp-product-000918' }), true);
  assert.equal(isImportedCatalogProduct({ id: 106185, slug: 'kcc-5101' }), false);
  assert.equal(isImportedCatalogProduct(null), false);
});

test('imported rows preserve source titles, codes and sale units without inferring a KCC family', () => {
  const inputs = [
    row(),
    row({ name: 'KCC하우스/600각/40201', product_code: '40201' }),
    row({ name: 'LX하우스10/0020', product_code: '0020', brands: { name: 'LX' } }),
    row({ name: '신한/리빙/70253-2', product_code: '70253-2', brands: { name: '신한' }, categories: { name: '벽지' }, unit: '롤' }),
  ];
  for (const source of inputs) {
    const before = structuredClone(source);
    const mapped = normalizeProductDetails(mapImportedProductRow(source));
    assert.equal(formatProductTitle(mapped), source.name);
    assert.equal(mapped.code, source.product_code);
    assert.equal(getProductUnit(mapped), source.unit);
    assert.equal(mapped.thickness, '규격 확인 필요');
    assert.equal(mapped.specs.size, '규격 확인 필요');
    assert.equal(mapped.price, 0);
    assert.doesNotMatch(getKccLineup(mapped), /센스타일|450각|600각|3\.0T/);
    assert.deepEqual(source, before, 'display mapping must not alter source records');
  }
});

test('explicit specifications survive while a thickness written in the source name is retained', () => {
  const explicit = mapImportedProductRow(row({ thickness: '2.5T', size_text: '500 × 500mm', unit: 'BOX' }));
  assert.equal(explicit.thickness, '2.5T');
  assert.equal(explicit.specs.size, '500 × 500mm');
  assert.equal(getProductUnit(explicit), 'BOX');
  const vinyl = normalizeProductDetails(mapImportedProductRow(row({
    name: 'LX장판(4.5T)84041', product_code: '84041',
    brands: { name: 'LX하우시스' }, categories: { name: '장판' }, unit: 'm',
  })));
  assert.equal(vinyl.thickness, '4.5T');
  assert.equal(formatProductTitle(vinyl), 'LX장판(4.5T)84041');
  assert.equal(getProductUnit(vinyl), 'm');
  assert.equal(importedProductFacts({}).size, '규격 확인 필요');
  assert.equal(importedProductFacts({}).unit, '판매 단위 문의');
});

test('an imported numeric code cannot acquire another brand image or gallery', () => {
  const product = mapImportedProductRow(row({
    id: 106123, slug: 'erp-product-000325', name: '베스트우드/1011',
    product_code: '1011', brands: { name: '베스트' },
  }));
  assert.deepEqual(getProductImageCandidates(product), ['/images/no-image.svg']);
  assert.ok(getAllProductImages(product).every(src => src === '/images/no-image.svg'));
  const legacy = { ...product, id: 'legacy-1011', slug: 'legacy-1011' };
  assert.ok(getProductImageCandidates(legacy).some(src => src.includes('/서울/합지/101-1.jpg')),
    'the ERP exception must not change ordinary manifest resolution');
});

test('a specifically registered imported product image is kept without a code-matched fallback', () => {
  const image = 'https://example.com/products/best-1011.jpg';
  const product = mapImportedProductRow(row({
    id: 106123, slug: 'erp-product-000325', name: '베스트우드/1011',
    product_code: '1011', brands: { name: '베스트' }, image_url: image,
  }));
  assert.deepEqual(getProductImageCandidates(product), [image]);
  assert.deepEqual(getAllProductImages(product), [image]);
});

test('ordinary KCC catalog titles and known specifications keep their existing behavior', () => {
  const product = { id: 'kcc-trendy-ts5548p', code: 'TS5548P', name: 'TS5548P', brand: 'KCC', category: '데코타일' };
  product.line = getKccLineup(product);
  assert.equal(product.line, '센스타일 트랜디 450각');
  assert.match(formatProductTitle(product), /KCC 센스타일 트랜디.*TS5548P.*3\.0T/);
  assert.equal(getProductUnit(product), 'BOX');
});

test('ERP detail and compact specification markup show source facts without unrelated catalog or performance claims', async () => {
  const bundled = await build({
    absWorkingDir: root,
    entryPoints: ['src/components/product/ImportedProductDetails.jsx'],
    bundle: true, platform: 'node', format: 'esm', write: false,
    logLevel: 'silent', define: { 'process.env.NODE_ENV': '"production"' },
  });
  const { default: ImportedProductDetails } = await import(
    `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
  );
  for (const product of [
    mapImportedProductRow(row()),
    mapImportedProductRow(row({ name: 'LX하우스10/0020', product_code: '0020', brands: { name: 'LX' } })),
  ]) {
    const html = renderToStaticMarkup(React.createElement(ImportedProductDetails, { product }));
    assert.ok(html.includes(product.name));
    assert.ok(html.includes(product.code));
    assert.match(html, /규격 확인 필요/);
    assert.match(html, /판매 단위/);
    assert.doesNotMatch(html, absentClaims);
    assert.doesNotMatch(html, /3\.0T|450각|환경.*인증|<img/);
    const compact = renderToStaticMarkup(React.createElement(ImportedProductDetails, { product, compact: true }));
    assert.match(compact, /규격 확인 필요/);
    assert.doesNotMatch(compact, absentClaims);
  }
});
