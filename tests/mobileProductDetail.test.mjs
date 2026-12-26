import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const css = readFileSync(new URL('../src/pages/MaterialDetail/MaterialDetail.css', import.meta.url), 'utf8');
const jsx = readFileSync(new URL('../src/pages/MaterialDetail/MaterialDetail.jsx', import.meta.url), 'utf8');
const nav = readFileSync(new URL('../src/components/layout/MobileBottomNavigation.css', import.meta.url), 'utf8');

test('gallery grid can shrink independently of photo count', () => {
  assert.match(css, /\.showroom-split-row\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1\.1fr\) minmax\(0, 0\.9fr\)/);
  assert.match(css, /@media\s*\(max-width: 991px\)[\s\S]*?\.showroom-split-row\s*\{[^}]*minmax\(0, 1fr\)/);
  assert.match(css, /\.showroom-visuals\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /\.showroom-thumb-strip\s*\{[^}]*min-width:\s*0[^}]*overflow-x:\s*auto/);
  assert.match(css, /\.showroom-thumb-box\s*\{[^}]*flex-shrink:\s*0/);
  assert.match(jsx, /productImages\.map\(\(src, idx\)/);
  assert.match(jsx, /<ConstructionCaseExamples onCasesLoaded=\{setGalleryCases\} material=\{item\}/);
});

test('mobile action bar clears actual bottom navigation and keeps action paths', () => {
  assert.match(nav, /@media \(max-width: 767\.98px\)/);
  assert.match(css, /@media \(max-width: 767\.98px\)\s*\{\s*\.product-detail-page \.mobile-cta-fixed-bar\s*\{[^}]*bottom:\s*calc\(var\(--mobile-bottom-nav-height, 58px\) \+ env\(safe-area-inset-bottom, 0px\)\)/);
  const bar = jsx.slice(jsx.indexOf('<div className="mobile-cta-fixed-bar">'), jsx.indexOf('{/* 장바구니 담기 완료 팝업 모달 */}'));
  assert.match(bar, /onClick=\{handleEstimate\}/);
  assert.match(bar, /href="tel:02-487-9775"/);
  assert.match(bar, /href=\{KAKAO_CHAT_URL\}[^>]*mobile-cta-kakao/);
  assert.match(bar, /onClick=\{handleAddToCart\}/);
  assert.match(bar, /onClick=\{handleDirectBuy\}/);
  assert.match(bar, /onClick=\{handleInstallationConsult\}/);
});

test('only the product detail touch layout suppresses duplicate floating overlays', () => {
  assert.match(css, /@media \(max-width: 991px\)[\s\S]*?\.main-content\.product-detail-page ~ \.floating-buttons-container,\s*\.main-content\.product-detail-page ~ \.right-float-mobile\s*\{\s*display:\s*none/);
  assert.match(css, /\.product-detail-page \.mobile-cta-sub-btn,\s*\.product-detail-page \.mobile-cta-main-btn\s*\{[^}]*min-height:\s*44px/);
});
