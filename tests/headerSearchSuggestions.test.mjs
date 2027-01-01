import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as searchUtils from '../src/utils/searchUtils.js';

const source = readFileSync(new URL('../src/components/layout/HeaderSearchSuggestions.jsx', import.meta.url), 'utf8');
const compiled = transformSync(source, { loader: 'jsx', format: 'cjs' }).code;
function loadSuggestions(searchMaterials) {
  const dependencies = new Map([
    ['react', React],
    ['../../utils/supabaseFetcher', { searchMaterials }],
    ['../../utils/searchUtils', searchUtils],
    ['../../utils/getSupabaseImageUrl', { getSupabaseImageUrl: value => value }],
  ]);
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(name => {
    assert(dependencies.has(name), `Unexpected dependency: ${name}`);
    return dependencies.get(name);
  }, module, module.exports);
  return module.exports;
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
function elementsWithClass(node, className, matches = []) {
  if (Array.isArray(node)) node.forEach(child => elementsWithClass(child, className, matches));
  else if (node && typeof node === 'object') {
    if (node.props?.className?.split(' ').includes(className)) matches.push(node);
    elementsWithClass(node.props?.children, className, matches);
  }
  return matches;
}

test('autocomplete waits 300ms and cancels an unopened or superseded search', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const results = [];
  const { startHeaderSuggestionSearch } = loadSuggestions((query, options) => {
    calls.push({ query, options });
    return Promise.resolve([{ id: 'current' }]);
  });
  const cancel = startHeaderSuggestionSearch('old', 'all', result => results.push(result));
  t.mock.timers.tick(299);
  assert.equal(calls.length, 0);
  cancel();
  const cancelCurrent = startHeaderSuggestionSearch(' TW5109G ', '데코타일', result => results.push(result));
  t.mock.timers.tick(299);
  assert.equal(calls.length, 0);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].query, 'TW5109G');
  assert.equal(calls[0].options.category, '데코타일');
  assert.equal(calls[0].options.limit, 8);
  assert.equal(calls[0].options.signal.aborted, false);
  assert.deepEqual(results, [{ query: 'TW5109G', category: '데코타일', items: [{ id: 'current' }] }]);
  cancelCurrent();
  assert.equal(calls[0].options.signal.aborted, true);
});

test('late results after a query/category change or dropdown close never replace current results', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = [];
  const results = [];
  const { startHeaderSuggestionSearch } = loadSuggestions((query, options) => new Promise(resolve => {
    pending.push({ query, options, resolve });
  }));
  const cancelOld = startHeaderSuggestionSearch('KCC', 'all', result => results.push(result));
  t.mock.timers.tick(300);
  cancelOld();
  const cancelNew = startHeaderSuggestionSearch('KCC', '데코타일', result => results.push(result));
  t.mock.timers.tick(300);
  pending[1].resolve([{ id: 'new' }]);
  await flush();
  pending[0].resolve([{ id: 'old' }]);
  await flush();
  assert.equal(pending[0].options.signal.aborted, true);
  assert.deepEqual(results, [{ query: 'KCC', category: '데코타일', items: [{ id: 'new' }] }]);
  cancelNew();
  const cancelClosed = startHeaderSuggestionSearch('closed', 'all', result => results.push(result));
  t.mock.timers.tick(300);
  cancelClosed();
  pending[2].resolve([{ id: 'closed' }]);
  await flush();
  assert.equal(results.length, 1);
});

test('failed searches settle to empty results and whitespace never starts a request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  let calls = 0;
  const results = [];
  const { startHeaderSuggestionSearch } = loadSuggestions(() => {
    calls++;
    return Promise.reject(new Error('offline'));
  });
  const cancel = startHeaderSuggestionSearch('   ', 'all', result => results.push(result));
  t.mock.timers.tick(300);
  cancel();
  assert.equal(calls, 0);
  const stop = startHeaderSuggestionSearch('unknown', '벽지', result => results.push(result));
  t.mock.timers.tick(300);
  await flush();
  assert.deepEqual(results, [{ query: 'unknown', category: '벽지', items: [] }]);
  stop();
});

test('current products retain metadata, highlights and encoded detail navigation', () => {
  const { HeaderSuggestionResults } = loadSuggestions(() => assert.fail('render must not fetch'));
  const paths = [];
  const item = { id: 'id', slug: '데코 타일/TW5109G', code: 'TW5109G', name: 'KCC TW5109G 우드',
    brand: 'KCC', line: '트랜디', thickness: '3.0T', specs: { size: '180×920mm' }, thumbnail: '/images/a.webp' };
  const props = { query: 'TW5109G', category: '데코타일',
    result: { query: 'TW5109G', category: '데코타일', items: [item] }, onNavigate: path => paths.push(path) };
  const html = renderToStaticMarkup(React.createElement(HeaderSuggestionResults, props));
  assert.match(html, /<b[^>]*>TW5109G<\/b>/);
  assert.match(html, /트랜디/);
  assert.match(html, /3.0T · 180×920mm/);
  assert.match(html, /src="\/images\/a.webp"/);
  elementsWithClass(HeaderSuggestionResults(props), 'search-result-item')[0].props.onClick();
  assert.deepEqual(paths, [`/materials/${encodeURIComponent(item.slug)}`]);
});

test('stale data displays loading and recommendations keep category-sensitive redirects', () => {
  const { HeaderSuggestionResults } = loadSuggestions(() => assert.fail('render must not fetch'));
  const paths = [];
  const props = { query: '센스타일', category: 'all', result: null, onNavigate: path => paths.push(path) };
  for (const result of [null, { query: 'old', category: 'all', items: [] }, { query: '센스타일', category: '벽지', items: [] }]) {
    const html = renderToStaticMarkup(React.createElement(HeaderSuggestionResults, { ...props, result }));
    assert.match(html, /검색 중/);
    assert.doesNotMatch(html, /추천 검색어|검색 결과가 없습니다/);
  }
  const current = { ...props, result: { query: '센스타일', category: 'all', items: [] } };
  const html = renderToStaticMarkup(React.createElement(HeaderSuggestionResults, current));
  assert.match(html, /추천 검색어/);
  const expected = [];
  searchUtils.handleSearchRedirect(searchUtils.generateAutocompleteSuggestions('센스타일')[0].query, path => expected.push(path));
  elementsWithClass(HeaderSuggestionResults(current), 'search-recommendation-item')[0].props.onClick();
  assert.deepEqual(paths, expected);
  const scoped = renderToStaticMarkup(React.createElement(HeaderSuggestionResults, {
    ...props, category: '벽지', result: { query: '센스타일', category: '벽지', items: [] },
  }));
  assert.match(scoped, /검색 결과가 없습니다/);
  assert.doesNotMatch(scoped, /추천 검색어/);
});
