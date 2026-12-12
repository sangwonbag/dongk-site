import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAutocompleteSuggestions, scoreProduct } from '../src/utils/materialSearchEngine.js';
import { getCachedSearchMaterials, searchMaterials, searchProductsServer } from '../src/utils/supabaseFetcher.js';

const bianco = /비앙코|비안코|bianco/i;

test('named patterns match catalog spellings without expanding to a color or generic pattern', async () => {
  const results = await searchMaterials('비앙코');
  assert.ok(results.some(item => item.code === 'DET6203'));
  assert.ok(results.some(item => item.code === 'FSU6701'));
  assert.ok(results.some(item => item.code === 'TS 5547P'));
  assert.ok(results.every(item => [item.name, item.productName, item.pattern].some(field => bianco.test(field || ''))));
  assert.ok(!results.some(item => ['DET6207', 'DET6208'].includes(item.code)));

  for (const alias of ['비안코', 'Bianco']) {
    const matches = await searchMaterials(alias);
    assert.deepEqual(new Set(matches.map(item => item.id)), new Set(results.map(item => item.id)));
  }
  assert.deepEqual(generateAutocompleteSuggestions('비앙코'), []);
});

test('browsing scope stays separate from the typed search term', async () => {
  const scope = { category: '데코타일', brand: 'KCC' };
  const results = await searchMaterials('비앙코', scope);
  assert.deepEqual(results.map(item => item.code), ['TS 5547P']);
  assert.deepEqual(getCachedSearchMaterials('비앙코', scope), results);
  assert.deepEqual(await searchProductsServer('비앙코', undefined, scope), results);
  assert.deepEqual(await searchMaterials('비앙코', { category: '벽지' }), []);
  assert.ok((await searchMaterials('비앙코', { brand: 'LX하우시스' })).some(item => item.code === 'DET6204'));
});

test('compound searches require the product to match every specified condition', async () => {
  assert.equal(scoreProduct({ name: '그레이 콘크리트' }, '베이지 콘크리트'), 0);
  assert.equal(scoreProduct({ name: '베이지 우드' }, '베이지 콘크리트'), 0);
  assert.ok(scoreProduct({ name: '베이지 콘크리트' }, '베이지 콘크리트 추천해줘') > 0);
  assert.equal(scoreProduct({ name: '라임오크' }, '라임'), 0);
  assert.equal(scoreProduct({ name: '라임 샌드스톤' }, '라임오크'), 0);
  assert.equal(scoreProduct({ name: '화이트 대리석', searchMetadata: { pattern_type: '스톤/대리석', color_family: '화이트' } }, '비앙코'), 0);
  assert.equal(scoreProduct({ name: '일반 회색 타일', description: '비앙코와 함께 시공 가능', keywords: ['비앙코'] }, '비앙코'), 0);

  assert.deepEqual((await searchMaterials('LX 24722')).map(item => item.code), ['CM24722']);
  const carpet = await searchMaterials('카페트타일');
  assert.ok(carpet.length > 30);
  assert.ok(carpet.every(item => item.category === '카페트타일' && !/롤카페트/.test(item.id.replaceAll('-', ''))));
  assert.deepEqual(await searchMaterials('LX 존재하지않는자재'), []);
});

test('explicit sizes and thickness are checked against product specifications', async () => {
  assert.equal(scoreProduct({ code: 'NK18', category: '장판', thickness: '2.0T' }, '장판 1.8'), 0);
  assert.ok(scoreProduct({ category: '장판', thickness: '1.8T' }, '장판 1.8') > 0);
  assert.ok(scoreProduct({ specs: { size: '457.2 × 457.2 mm' } }, '450각') > 0);
  assert.equal(scoreProduct({ specs: { size: '600 × 1200 mm' } }, '600x600'), 0);
  assert.equal(scoreProduct({ name: '매트', category: '데코타일', specs: { size: '450mm × 900mm' } }, '450각'), 0);
});
