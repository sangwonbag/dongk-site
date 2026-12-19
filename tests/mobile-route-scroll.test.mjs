import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldResetMobileScroll, shouldResetRouteScroll, scrollToPageTop } from '../src/utils/mobileRouteScroll.js';

const location = (pathname, key, search = '', hash = '') => ({ pathname, key, search, hash });

test('initial visits and new mobile pages reset across push, replace and pop', () => {
  const old = location('/materials', 'a', '?brand=KCC');
  assert.equal(shouldResetMobileScroll(null, old, 'POP'), true);
  for (const action of ['PUSH', 'REPLACE', 'POP']) {
    for (const path of ['/', '/estimate/request', '/cart', '/materials/123', '/cases', '/samplebooks', '/mypage']) {
      assert.equal(shouldResetMobileScroll(old, location(path, 'b'), action), true);
    }
  }
});

test('search, filter and anchor changes do not reset within a route', () => {
  const old = location('/materials', 'a');
  assert.equal(shouldResetMobileScroll(old, location('/materials', 'b', '?q=비앙코'), 'REPLACE'), false);
  assert.equal(shouldResetMobileScroll(old, location('/materials', 'c', '?brand=KCC'), 'PUSH'), false);
  assert.equal(shouldResetMobileScroll(old, location('/materials', 'd', '', '#products'), 'PUSH'), false);
  assert.equal(shouldResetMobileScroll(old, old, 'PUSH'), false);
  assert.equal(shouldResetMobileScroll(old, location('/materials', 'e'), 'PUSH'), true);
});

test('scroll is instant with positional fallback for older Safari', () => {
  const calls = [];
  const oldWindow = globalThis.window;
  try {
    globalThis.window = { scrollTo: (...args) => calls.push(args) };
    scrollToPageTop();
    assert.deepEqual(calls, [[{ top: 0, left: 0, behavior: 'instant' }]]);
    globalThis.window = { scrollTo: (...args) => {
      if (args.length === 1) throw new Error('unsupported options');
      calls.push(args);
    } };
    scrollToPageTop();
    assert.deepEqual(calls.at(-1), [0, 0]);
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});

test('desktop new routes reset on push/replace but leave initial and history restoration alone', () => {
  const old = location('/samplebooks', 'a');
  for (const action of ['PUSH', 'REPLACE']) {
    for (const path of ['/', '/estimate/request', '/cart', '/materials', '/materials/123', '/cases']) {
      assert.equal(shouldResetRouteScroll(old, location(path, 'b'), action), true);
    }
  }
  assert.equal(shouldResetRouteScroll(old, location('/estimate/request', 'b'), 'POP'), false);
  assert.equal(shouldResetRouteScroll(null, old, 'POP'), false);
});

test('desktop same path filter, anchor and repeat navigation do not reset', () => {
  const old = location('/materials', 'a');
  for (const next of [
    location('/materials', 'b', '?q=비앙코'),
    location('/materials', 'c', '', '#products'),
    location('/materials', 'd'),
  ]) {
    assert.equal(shouldResetRouteScroll(old, next, 'PUSH'), false);
  }
});

test('desktop material detail list return preserves only existing saved offsets', () => {
  const list = location('/materials', 'b', '?category=데코타일');
  const detail = location('/materials/123', 'a');
  for (const action of ['PUSH', 'REPLACE']) {
    assert.equal(shouldResetRouteScroll(detail, list, action, { hasSavedMaterialsScroll: true }), false);
    assert.equal(shouldResetRouteScroll(detail, list, action, { hasSavedMaterialsScroll: false }), true);
    assert.equal(shouldResetRouteScroll(location('/samplebooks', 'a'), list, action, { hasSavedMaterialsScroll: true }), true);
  }
});

test('combined route policy retains existing mobile decisions', () => {
  const old = location('/materials/123', 'a');
  for (const action of ['PUSH', 'REPLACE', 'POP']) {
    for (const next of [location('/materials', 'b'), location('/materials/123', 'c', '?q=x'), location('/materials/123', 'd')]) {
      assert.equal(shouldResetRouteScroll(old, next, action, { isMobile: true, hasSavedMaterialsScroll: true }),
        shouldResetMobileScroll(old, next, action));
    }
  }
});
