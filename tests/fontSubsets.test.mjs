import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';

const css = readFileSync(new URL('../src/styles/vendor/pretendard.css', import.meta.url), 'utf8');
test('shared variable subsets retain Korean coverage and every existing weight', () => {
  const covered = new Set();
  let count = 0;
  postcss.parse(css).walkAtRules('font-face', face => {
    count += 1;
    const declarations = Object.fromEntries(face.nodes.filter(node => node.type === 'decl').map(node => [node.prop, node.value]));
    assert.equal(declarations['font-family'].replaceAll(/['"]/g, ''), 'Pretendard');
    assert.equal(declarations['font-display'], 'swap');
    const [min, max] = declarations['font-weight'].split(/\s+/).map(Number);
    assert(min <= 100 && max >= 900, 'all existing site weights use one shared subset');
    assert.match(declarations.src, /^url\(https:\/\/cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard@v1\.3\.9\/packages\/pretendard\/dist\/web\/variable\/woff2-dynamic-subset\/PretendardVariable\.subset\.\d+\.woff2\) format\('woff2-variations'\)$/);
    for (const range of declarations['unicode-range'].split(',')) {
      const [first, last = first] = range.trim().replace(/^U\+/i, '').split('-').map(value => parseInt(value, 16));
      for (let code = first; code <= last; code++) covered.add(code);
    }
  });
  assert.equal(count, 92);
  for (let code = 0xAC00; code <= 0xD7A3; code++) assert(covered.has(code), `missing Korean syllable U+${code.toString(16)}`);
  for (const char of 'DKFloor0123456789') assert(covered.has(char.codePointAt(0)), char);
});

test('the page loads the local subset stylesheet instead of full font files', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /rel="stylesheet" href="\/src\/styles\/vendor\/pretendard\.css"/);
  assert.doesNotMatch(html, /https:[^"]+pretendard[^" ]*\.css|rel="preload"[^>]*as="font"/);
  assert.match(readFileSync(new URL('../src/styles/vendor/PRETENDARD-LICENSE.txt', import.meta.url), 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
});
