import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { materials } from '../src/data/materials.db.js';
import { FALLBACK_CASES } from '../src/data/fallbackCases.js';
import { caseMaterialIndex } from '../src/data/caseMaterialIndex.generated.js';
import { renderCaseMaterialIndex } from '../scripts/generateCaseMaterialIndex.mjs';
import { createCaseMaterialResolver } from '../src/utils/caseMaterialResolver.js';
import * as fullCatalog from '../src/utils/caseMaterialUtils.js';
import * as publicCatalog from '../src/utils/publicCaseMaterialUtils.js';
import { formatCaseTitle, formatCaseSlashTitle } from '../src/utils/caseTitleUtils.js';

const read = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');

test('the generated public index preserves every canonical id, SKU, brand and category in source order', () => {
  assert.deepEqual(caseMaterialIndex, materials.map(material => [
    material.id ?? '', material.code ?? '', material.brand ?? '', material.category ?? '',
  ]));
  const generated = read('../src/data/caseMaterialIndex.generated.js');
  assert.equal(generated.replaceAll('\r\n', '\n'), renderCaseMaterialIndex(materials), 'regenerate the index after changing materials.db.js');
  assert(Buffer.byteLength(generated) < Buffer.byteLength(read('../src/data/materials.db.js')) / 5,
    'public links should not ship full descriptions, image lists or prices');
  const scripts = JSON.parse(read('../package.json')).scripts;
  for (const command of [scripts.predev, scripts.prebuild]) assert.match(command, /node scripts\/generateCaseMaterialIndex\.mjs/);
});

test('all fallback case links and category-based display titles match the complete catalog', () => {
  const { code } = transformSync(read('../src/utils/caseTitleUtils.js'), { format: 'cjs' });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(id => {
    assert.equal(id, './publicCaseMaterialUtils.js');
    return fullCatalog;
  }, module, module.exports);
  const completeCatalogTitles = module.exports;
  const cases = [...FALLBACK_CASES,
    { title: 'KCC NK20-4951 바닥재', material_summary: 'KCC NK20-4951' },
    { title: '새 상품', material_summary: '등록 상품', products: { slug: 'new-verified-db-product', product_code: 'NEW123', name: '새 상품' } },
    { material_summary: '대진 DOT8220' },
    { material_summary: '가상의자재 UNKNOWN999' },
    { material_summary: 'KCC TW5109G, LX PTT8698' },
  ];
  for (const item of cases) {
    assert.deepEqual(publicCatalog.resolveCaseMaterialLinks(item), fullCatalog.resolveCaseMaterialLinks(item), item.title || item.material_summary);
    assert.equal(formatCaseTitle(item), completeCatalogTitles.formatCaseTitle(item), item.title);
    assert.equal(formatCaseSlashTitle(item), completeCatalogTitles.formatCaseSlashTitle(item), item.title);
  }
  assert.match(formatCaseTitle(cases[FALLBACK_CASES.length]), /장판 시공$/);
});

test('public links retain exact joined slugs and never guess unknown or partial SKUs', () => {
  const known = publicCatalog.resolveCaseMaterialLinks({ material_summary: 'KCC TW5109G' });
  assert.equal(decodeURIComponent(known[0].path), '/materials/데코타일-kcc-kcc_wood-tw-5109g');
  const joined = publicCatalog.resolveCaseMaterialLinks({
    material_summary: '정확한 제품 연결', products: { slug: '새-상품-검증된-slug', product_code: 'NEW123' },
  });
  assert.equal(joined[0].path, '/materials/' + encodeURIComponent('새-상품-검증된-slug'));
  assert.equal(joined[0].code, 'NEW123');
  assert.equal(publicCatalog.resolveCaseMaterialLinks({ material_summary: '가상의자재 UNKNOWN999' })[0].path, null);
  assert.equal(publicCatalog.matchMaterialFromText('KCC TW5109'), null);
  assert.equal(publicCatalog.matchMaterialFromText('LX TW5109G'), null);
  assert.equal(publicCatalog.matchMaterialFromText('대진 DOT8220').id, '데코타일-대진-dot8220');
});

test('the shared matcher preserves duplicate-SKU ambiguity and exact brand boundaries', () => {
  const matcher = createCaseMaterialResolver([
    { id: 'kcc-one', brand: 'KCC', code: 'AB123' },
    { id: 'kcc-two', brand: 'KCC', code: 'AB123' },
    { id: 'lx-one', brand: 'LX', code: 'AB123' },
    { id: 'kcc-longer', brand: 'KCC', code: 'AB1234' },
  ]);
  assert.equal(matcher.matchMaterialFromText('KCC AB123'), null);
  assert.equal(matcher.matchMaterialFromText('LX AB123').id, 'lx-one');
  assert.equal(matcher.matchMaterialFromText('KCC AB1234').id, 'kcc-longer');
  assert.equal(matcher.matchMaterialFromText('AB1234', 'KCC').id, 'kcc-longer');
  assert.equal(matcher.matchMaterialFromText('300 × 300mm · AB1234', 'KCC'), null);
});

test('admin lookup and search still return complete original catalog objects', () => {
  const matched = fullCatalog.matchMaterialFromText('KCC TW5109G');
  assert.strictEqual(matched, materials.find(material => material.id === matched.id));
  assert(matched.image && matched.name, 'admin receives complete material fields');
  const results = fullCatalog.searchMaterialsForAdmin('TS5534', 5);
  assert(results.length > 0 && results.length <= 5);
  for (const item of results) {
    assert.strictEqual(item, materials.find(material => material.id === item.id));
    assert(item.image && item.name);
  }
  assert.deepEqual(fullCatalog.searchMaterialsForAdmin('  '), []);
});

test('public case helpers have no static dependency on the full material catalog', () => {
  const visited = new Set();
  function visit(url) {
    if (visited.has(url.href)) return;
    visited.add(url.href);
    assert.doesNotMatch(url.pathname, /\/materials\.db\.js$/);
    const code = readFileSync(url, 'utf8');
    for (const [, relative] of code.matchAll(/import\s+[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g)) {
      if (relative.startsWith('.')) visit(new URL(relative, url));
    }
  }
  visit(new URL('../src/utils/publicCaseMaterialUtils.js', import.meta.url));
  visit(new URL('../src/utils/caseTitleUtils.js', import.meta.url));
  assert([...visited].some(url => url.endsWith('/caseMaterialIndex.generated.js')));
  for (const file of ['../src/pages/Home/Home.jsx', '../src/pages/Cases/CaseCard.jsx']) {
    assert.match(read(file), /from ['"]\.\.\/\.\.\/utils\/publicCaseMaterialUtils['"]/);
    assert.doesNotMatch(read(file), /from ['"]\.\.\/\.\.\/utils\/caseMaterialUtils['"]/);
  }
});
