import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { transformSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderPageHtml } from '../scripts/lib/seoHtml.mjs';

const require = createRequire(import.meta.url);
const source = relative => readFileSync(new URL(relative, import.meta.url), 'utf8');
const baseHtml = source('../index.html');
function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)]
    .map(([, key, value]) => [key, value.replaceAll('&amp;', '&')]));
}

test('the shared HTML shell does not prioritize an image from an unrelated route', () => {
  for (const route of ['/', '/samplebooks', '/materials/example']) {
    const html = renderPageHtml(baseHtml, {
      title: '동경바닥재', canonical: `https://dkfloor.co.kr${route}`, contentHtml: '<main>자재 정보</main>',
    });
    const links = [...html.matchAll(/<link\b[^>]*>/g)].map(([tag]) => attributes(tag));
    assert.deepEqual(links.filter(link => link.rel === 'preload' && link.as === 'image'), [], route);
    assert.equal(links.some(link => /images\.unsplash\.com|cdnjs\.cloudflare\.com/.test(link.href)), false, route);
    assert(links.some(link => link.rel === 'stylesheet' && link.href.includes('pretendard')), 'font stylesheet remains available');
    assert.match(html, /<script type="module" src="\/src\/main\.jsx"><\/script>/);
  }
});

function compile(relative, dependencies, loader = 'js') {
  const { code } = transformSync(source(relative), {
    loader, format: 'cjs', define: { 'import.meta.env': '{"PROD":true}' },
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(dependencies, module, module.exports);
  return module.exports;
}

test('the visible first homepage banner retains eager high-priority responsive delivery', () => {
  const helper = compile('../src/utils/responsiveImage.js', require);
  const Image = compile('../src/components/ui/ResponsiveImage.jsx', id =>
    id === '../../utils/responsiveImage' ? helper : require(id), 'jsx').default;
  const dependencies = new Map([
    ['react', React],
    ['react-router-dom', { Link: ({ to, ...props }) => React.createElement('a', { href: to, ...props }) }],
    ['lucide-react', Object.fromEntries(['ChevronLeft', 'ChevronRight', 'Pause', 'Play'].map(name => [name, () => null]))],
    ['../../utils/routePreloader', { preloadRoute() {} }],
    ['../ui/ResponsiveImage', { default: Image, __esModule: true }],
    ['./HomePromoBanner.css', {}],
  ]);
  const Banner = compile('../src/components/home/HomePromoBanner.jsx', id => {
    if (dependencies.has(id)) return dependencies.get(id);
    if (/^\.\.\/\.\.\/assets\/banners\/[^/]+\.jpg$/.test(id)) return `/assets/${id.split('/').at(-1)}`;
    throw new Error(`Unexpected banner dependency: ${id}`);
  }, 'jsx').default;
  const html = renderToStaticMarkup(React.createElement(Banner));
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => attributes(tag))
    .filter(image => image.class === 'promo-slide-full-img');
  assert.equal(images.length, 3);
  assert.equal(images[0].loading, 'eager');
  assert.equal(images[0].fetchPriority, 'high');
  assert.equal(images[0].width, '1024');
  assert.equal(images[0].height, '576');
  const first = new URL(images[0].src, 'https://dkfloor.co.kr');
  assert.equal(first.pathname, '/_vercel/image');
  assert.equal(first.searchParams.get('url'), '/assets/promo-banner-1-kcc.jpg');
  assert.equal(first.searchParams.get('q'), '90');
  assert.match(images[0].srcSet, /384w, .*640w, .*828w, .*1200w/);
  assert(images[0].sizes.includes('100vw'));
  for (const image of images.slice(1)) {
    assert.equal(image.loading, 'lazy');
    assert.notEqual(image.fetchPriority, 'high');
  }
});
