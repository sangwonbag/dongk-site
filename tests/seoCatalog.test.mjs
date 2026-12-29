import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildSeoCatalog, fetchSeoDatabaseRows, prepareSeoCatalog, loadSeoCatalog,
  getSeoProductKeys, isSafeSeoRouteKey, validSeoDate,
} from '../scripts/lib/seoCatalog.mjs';

const local = (id, code = 'FSU6101', overrides = {}) => ({
  id, code, name: `유성 피네오 ${code}`, brand: '유성', category: '데코타일',
  thumbnail: '/images/fineo.png', specs: { size: '600×600mm', packing: '9장/BOX' }, ...overrides,
});
const database = (id, slug, overrides = {}) => ({
  id, slug, product_code: 'FSU6101', name: '유성 피네오 FSU6101',
  brands: { id: 1, name: '유성' }, categories: { id: 1, name: '데코타일' },
  is_active: true, image_url: 'https://example.com/fineo.png', ...overrides,
});

test('DB-only new product is included; DB slug is canonical and numeric id is an alias', () => {
  const result = buildSeoCatalog({ localProducts: [], databaseRows: [database(21, 'new-fineo')] });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'new-fineo');
  assert.deepEqual(getSeoProductKeys(result[0]), ['new-fineo', '21', 'FSU6101']);
});

test('matching DB replaces one local route, enriches specs and suppresses inactive fallback', () => {
  const raw = local('yuseong-fineo-unique-fsu6101');
  const active = buildSeoCatalog({ localProducts: [raw], databaseRows: [database(1, 'db-fineo')] });
  assert.equal(active.length, 1);
  assert.equal(active[0].id, 'db-fineo');
  assert.equal(active[0].specs.packing, '9장/BOX');
  assert.ok(active[0]._seoAliases.includes(raw.id));
  assert.deepEqual(buildSeoCatalog({ localProducts: [raw], databaseRows: [database(1, 'db-fineo', { is_active: false })] }), []);
});

test('same code across brands and lineups keeps distinct canonical products and omits ambiguous code aliases', () => {
  const products = [local('oak-line-1', 'OAK', { brand: '구정', category: '마루', line: '라인1' }),
    local('oak-line-2', 'OAK', { brand: '구정', category: '마루', line: '라인2' }),
    local('other-brand-oak', 'OAK', { brand: '동화', category: '마루' })];
  const result = buildSeoCatalog({ localProducts: products, databaseRows: [] });
  assert.equal(result.length, 3);
  assert.ok(result.every(product => !product._seoAliases.includes('OAK')));
});

test('ambiguous inactive code requires reviewed mapping instead of resurrecting or deleting a guessed local item', () => {
  assert.throws(() => buildSeoCatalog({
    localProducts: [local('line-1'), local('line-2')],
    databaseRows: [database(1, 'db-hidden', { is_active: false })],
  }), /Ambiguous inactive/);
});

test('exact identifiers match even when the composite code is shared', () => {
  const result = buildSeoCatalog({
    localProducts: [local('line-1'), local('line-2')],
    databaseRows: [database(1, 'line-1', { is_active: false })],
  });
  assert.deepEqual(result.map(product => product.id), ['line-2']);
});

test('a weak code match never steals a later exact canonical match after a code correction', () => {
  const result = buildSeoCatalog({
    localProducts: [local('prestige-ash', '애쉬')],
    databaseRows: [database(1, 'heritage-ash', { product_code: '애쉬' }), database(2, 'prestige-ash', { product_code: '애쉬 (프레스티지)' })],
  });
  assert.deepEqual(result.map(product => product.id), ['heritage-ash', 'prestige-ash']);
  assert.equal(result.find(product => product.id === 'prestige-ash').specs.packing, '9장/BOX');
});

test('canonical path wins over a code alias; unsafe identifiers fail and unsafe aliases disappear', () => {
  const result = buildSeoCatalog({ localProducts: [local('ABC', 'ONE'), local('second', 'ABC')], databaseRows: [] });
  assert.ok(!result.find(product => product.id === 'second')._seoAliases.includes('ABC'));
  assert.throws(() => buildSeoCatalog({ localProducts: [local('../escape')], databaseRows: [] }), /Invalid SEO route/);
  assert.equal(isSafeSeoRouteKey('%2e%2e'), false);
  assert.equal(isSafeSeoRouteKey('유성-피네오-6101'), true);
  const safe = buildSeoCatalog({ localProducts: [local('safe-id', '../unsafe')], databaseRows: [] });
  assert.deepEqual(safe[0]._seoAliases, []);
});

test('public projection drops price, credentials and invalid dates; unsafe image schemes are omitted', () => {
  const result = buildSeoCatalog({ localProducts: [local('safe', 'X', {
    price: 50000, service_role_key: 'never-write-me', thumbnail: 'javascript:alert(1)', updated_at: '2026-02-30',
  })], databaseRows: [] });
  assert.equal(result[0].thumbnail, '');
  assert.equal(result[0].updated_at, undefined);
  assert.ok(!JSON.stringify(result).includes('never-write-me'));
  assert.ok(!Object.hasOwn(result[0], 'price'));
  assert.equal(validSeoDate('2026-12-01T03:00:00Z'), '2026-12-01T03:00:00.000Z');
});

test('database relation hidden by public RLS suppresses a matching local fallback', () => {
  const result = buildSeoCatalog({ localProducts: [local('known')], databaseRows: [database(1, 'known', {
    brands: null, brand: '유성', category: '데코타일',
  })] });
  assert.deepEqual(result, []);
});

test('runtime category visibility removes accessories before assigning public aliases', () => {
  const filterVisibleProducts = products => products.filter(product => !['부자재', '부자재류'].includes(product.category));
  const result = buildSeoCatalog({
    localProducts: [local('visible-tile', 'TILE'), local('hidden-glue', 'GLUE', { category: '부자재' })],
    databaseRows: [database(2, 'hidden-db-accessory', { product_code: 'SEALANT', categories: { name: '부자재류' } })],
    filterVisibleProducts,
  });
  assert.deepEqual(result.map(product => product.id), ['visible-tile']);
  assert.ok(!JSON.stringify(result).includes('GLUE'));
  assert.ok(!JSON.stringify(result).includes('hidden-db-accessory'));
});

test('pagination reads all 1,001 products and includes inactive statuses in the query', async () => {
  const all = Array.from({ length: 1001 }, (_, index) => database(index + 1, `product-${index + 1}`));
  const calls = [];
  const rows = await fetchSeoDatabaseRows({ url: 'https://example.supabase.co', apiKey: 'sb_publishable_test', fetchImpl: async url => {
    calls.push(String(url));
    assert.equal(url.searchParams.has('is_active'), false);
    const offset = Number(url.searchParams.get('offset'));
    const chunk = all.slice(offset, offset + 1000);
    return new Response(JSON.stringify(chunk), { headers: { 'content-range': `${offset}-${offset + chunk.length - 1}/1001` } });
  } });
  assert.equal(rows.length, 1001);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].includes('offset=1000'));
});

test('API error, missing credentials, truncated pages and changed row counts fail the build', async () => {
  const args = { url: 'https://example.supabase.co', apiKey: 'test', pageSize: 1 };
  await assert.rejects(fetchSeoDatabaseRows({ url: args.url }), /requires/);
  await assert.rejects(fetchSeoDatabaseRows({ ...args, fetchImpl: async () => new Response('{}', { status: 503 }) }), /HTTP 503/);
  await assert.rejects(fetchSeoDatabaseRows({ ...args, fetchImpl: async () => new Response('[]', { headers: { 'content-range': '0-0/1' } }) }), /truncated/);
  let count = 0;
  await assert.rejects(fetchSeoDatabaseRows({ ...args, fetchImpl: async () => {
    count += 1;
    return new Response(JSON.stringify([database(count, `p${count}`)]), { headers: { 'content-range': `0-0/${count === 1 ? 2 : 3}` } });
  } }), /changed during/);
});

test('prepared snapshot is shared, detects corruption and refuses offline production use', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dk-seo-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, 'src/data'), { recursive: true });
  await fs.mkdir(path.join(dir, 'src/config'), { recursive: true });
  await fs.writeFile(path.join(dir, 'package.json'), '{"type":"module"}');
  await fs.writeFile(path.join(dir, 'src/data/materials.db.js'), 'export const materials = [];');
  await fs.writeFile(path.join(dir, 'src/data/fineoUniqueMaterials.generated.js'), `export const fineoUniqueMaterials = ${JSON.stringify([local('fineo-local')])};`);
  const visibilityPath = path.join(dir, 'src/config/categoryConfig.js');
  await fs.writeFile(visibilityPath, 'export const filterVisibleProducts = products => products.filter(product => product.category !== "부자재");');
  await assert.rejects(loadSeoCatalog(dir), /Run scripts/);
  await assert.rejects(prepareSeoCatalog(dir, { env: { SEO_CATALOG_MODE: 'local', VERCEL_ENV: 'production' } }), /never production/);
  await assert.rejects(prepareSeoCatalog(dir, { env: { SEO_CATALOG_MODE: 'local', VERCEL_ENV: 'preview' } }), /never production/);
  const fixtureEnv = { SEO_CATALOG_MODE: 'local', GITHUB_SHA: 'f'.repeat(40) };
  const snapshot = await prepareSeoCatalog(dir, { env: fixtureEnv });
  assert.equal(snapshot.publicProductCount, 1);
  assert.equal(snapshot.sourceCommit, fixtureEnv.GITHUB_SHA);
  assert.equal(snapshot.sources.at(-1).path, 'src/config/categoryConfig.js');
  assert.deepEqual(await loadSeoCatalog(dir), snapshot.products);
  await assert.rejects(loadSeoCatalog(dir, { env: { CI: 'true' } }), /cannot be consumed in production/);
  await assert.rejects(loadSeoCatalog(dir, { env: { VERCEL_ENV: 'preview' } }), /cannot be consumed in production/);
  await assert.rejects(loadSeoCatalog(dir, { env: { GITHUB_SHA: 'e'.repeat(40) } }), /another source commit/);
  const file = path.join(dir, '.seo-build/catalog.json');
  const tampered = JSON.parse(await fs.readFile(file, 'utf8'));
  tampered.products[0].name = 'changed';
  await fs.writeFile(file, JSON.stringify(tampered));
  await assert.rejects(loadSeoCatalog(dir), /validation failed/);
  await prepareSeoCatalog(dir, { env: fixtureEnv });
  await fs.writeFile(visibilityPath, 'export const filterVisibleProducts = products => products;');
  await assert.rejects(loadSeoCatalog(dir), /changed after snapshot/);
});
