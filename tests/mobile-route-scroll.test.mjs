import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldResetMobileScroll, scrollToPageTop } from '../src/utils/mobileRouteScroll.js';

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
