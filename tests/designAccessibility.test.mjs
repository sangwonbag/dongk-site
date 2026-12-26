import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const globalCss = read('src/styles/index.css');
const material = read('src/pages/Materials/Materials.css');
const estimate = read('src/pages/Estimate/EstimateRequest.css');
const headerCss = read('src/components/layout/Header.css');
const header = read('src/components/layout/Header.jsx');
const mobileHeader = read('src/components/layout/MobileAppHeader.jsx');

const lum = hex => {
  const channels = hex.slice(1).match(/../g).map(s => Number.parseInt(s, 16) / 255)
    .map(s => s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
};
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
const token = name => {
  const value = globalCss.match(new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{6});'));
  assert.ok(value, 'expected defined hex token ' + name);
  return value[1];
};

test('viewport allows zoom and preserves safe area', () => {
  const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.match(viewport, /width=device-width/);
  assert.match(viewport, /viewport-fit=cover/);
  assert.doesNotMatch(viewport, /maximum-scale|user-scalable/);
});

test('defined role colours pass contrast in their documented pairs', () => {
  const charcoal = token('text');
  assert.ok(contrast(charcoal, token('dk-design-gold')) >= 4.5);
  assert.ok(contrast(charcoal, token('dk-design-gold-hover')) >= 4.5);
  const strong = token('dk-design-gold-strong');
  for (const background of ['#FFFFFF', '#F7F7F5', token('dk-design-gold-tint')]) {
    assert.ok(contrast(strong, background) >= 4.5);
    assert.ok(contrast(token('dk-design-focus'), background) >= 3);
  }
  assert.ok(contrast(token('dk-design-focus'), charcoal) >= 3);
});

test('verified selectors use dedicated accessible gold rather than overridden legacy names', () => {
  assert.match(globalCss, /\.btn-accent\s*\{[^}]*background-color:\s*var\(--dk-design-gold\);[^}]*color:\s*var\(--text\)/);
  assert.match(globalCss, /\.estimate-toast-actions \.btn-primary\s*\{[^}]*background-color:\s*var\(--dk-design-gold\);[^}]*color:\s*var\(--text\)/);
  assert.match(globalCss, /\.estimate-badge\s*\{[^}]*background-color:\s*var\(--dk-design-gold\);[^}]*color:\s*var\(--text\)/);
  assert.match(globalCss, /outline: 2px solid var\(--dk-design-focus\)/);
  assert.match(material, /\.filter-tab\.active\s*\{[^}]*background-color:\s*var\(--dk-design-gold-tint\);[^}]*color:\s*var\(--dk-design-gold-strong\)/);
  assert.match(estimate, /\.est-actions \.btn-submit\s*\{[^}]*background:\s*var\(--dk-design-gold\);[^}]*color:\s*var\(--text\)/);
  assert.match(headerCss, /\.header-search-submit-btn:hover\s*\{[^}]*background:\s*var\(--dk-design-gold-strong\)/);
});

test('source semantics preserve the search name and route-specific page headings', () => {
  assert.match(header, /className="header-search-input-wide"\s*aria-label="[^"]+"/);
  assert.match(mobileHeader, /contentOwnsHeading = isMaterials \|\| isDetail \|\| isEstimate \|\| location\.pathname === "\/quote"/);
  assert.match(mobileHeader, /contentOwnsHeading \? \(\s*<div className="mobile-header-title">/);
  for (const [path, text] of [
    ['src/pages/Materials/Materials.jsx', '자재찾기'],
    ['src/pages/Estimate/EstimateRequest.jsx', '무료 견적문의']
  ]) {
    assert.ok(read(path).includes(text));
    assert.equal((read(path).match(/<h1(?:\s|>)/g) || []).length, 1);
  }
  assert.match(read('src/pages/MaterialDetail/MaterialDetail.jsx'), /<h1 className="showroom-product-title">/);
});

test('background alias does not use a dark text role; reduced motion is scoped', () => {
  assert.match(globalCss, /--gray:\s*var\(--bg-alt\)/);
  for (const name of ['border-light', 'shadow-xl', 'text-main', 'intro-bg', 'point-gold-hover']) {
    assert.ok(globalCss.includes('--' + name + ':'), name);
  }
  assert.match(globalCss, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.estimate-toast\s*\{\s*animation:\s*none;/);
});
