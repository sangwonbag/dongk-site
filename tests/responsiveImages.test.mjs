import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { transformSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IMAGE_WIDTHS, IMAGE_QUALITIES, optimizableImageSource, getResponsiveImageProps } from '../src/utils/responsiveImage.js';
import { createProductMeta } from '../scripts/lib/seoHtml.mjs';

const origin = 'https://dkfloor.co.kr';
const storage = 'https://ymoshkaiwvnmhhcglpjj.supabase.co/storage/v1/object/public/materials/';
const pinned = `https://raw.githubusercontent.com/sangwonbag/dongk-site/${'a'.repeat(40)}/public/images/`;
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('the hidden startup SEO product snapshot does not eagerly fetch an extra full-size original', () => {
  const meta = createProductMeta({ id: 'test-image', name: 'Test material', brand: 'Test', category: '마루', thumbnail: '/images/floor.jpg' });
  assert.match(meta.contentHtml, /<img[^>]+loading="lazy"[^>]+decoding="async"/);
  assert.match(meta.contentHtml, /src="https:\/\/dkfloor\.co\.kr\/images\/floor\.jpg"/);
  assert.equal(meta.ogImage, 'https://dkfloor.co.kr/images/floor.jpg');
});
const accepted = [
  ['/images/floor.jpg', '/images/floor.jpg'],
  ['/samplebook-assets/covers/book.PNG', '/samplebook-assets/covers/book.PNG'],
  ['/assets/banner.WeBp', '/assets/banner.WeBp'],
  ['https://dkfloor.co.kr/images/floor.avif', '/images/floor.avif'],
  ['https://www.dkfloor.co.kr/images/floor.JPEG', '/images/floor.JPEG'],
  [`${storage}한글 바닥 & 100%25.jpg`, `${storage}%ED%95%9C%EA%B8%80%20%EB%B0%94%EB%8B%A5%20&%20100%25.jpg`],
  [`${pinned}cover.JPG`, `${pinned}cover.JPG`],
];

test('only public raster assets on reviewed paths and hosts enter the optimizer', () => {
  for (const [source, canonical] of accepted) assert.equal(optimizableImageSource(source), canonical, source);
  const rejected = [
    undefined, null, 42, '', ' /images/a.jpg', '/images/a.jpg ',
    'images/a.jpg', '//dkfloor.co.kr/images/a.jpg', 'http://dkfloor.co.kr/images/a.jpg',
    'https://user:pass@dkfloor.co.kr/images/a.jpg', 'https://dkfloor.co.kr:8443/images/a.jpg',
    'https://dkfloor.co.kr.evil.example/images/a.jpg', 'https://elsewhere.example/images/a.jpg',
    '/private/a.jpg', '/api/a.jpg', '/images/a.svg', '/images/a.gif', '/images/a.pdf',
    '/images/a.jpg?v=2', '/images/a.jpg#preview', '/images/a%2fb.jpg', '/images/a%5cb.jpg',
    '/images/a%00.jpg', '/images/a\\b.jpg', '/images/a\nb.jpg',
    'data:image/png;base64,AA==', 'blob:https://dkfloor.co.kr/a', 'javascript:alert(1)',
    `${storage}a.jpg?token=secret`,
    'https://ymoshkaiwvnmhhcglpjj.supabase.co/storage/v1/object/sign/materials/a.jpg?token=secret',
    'https://ymoshkaiwvnmhhcglpjj.supabase.co/storage/v1/object/public/other/a.jpg',
    'https://raw.githubusercontent.com/sangwonbag/dongk-site/main/public/images/a.jpg',
    `https://raw.githubusercontent.com/other/dongk-site/${'a'.repeat(40)}/public/images/a.jpg`,
  ];
  for (const source of rejected) {
    assert.equal(optimizableImageSource(source), null, String(source));
    assert.deepEqual(getResponsiveImageProps(source, { enabled: true }), { src: source });
  }
});

test('optimizer query encoding preserves Korean names, spaces, percent signs, ampersands and encoded fragments', () => {
  const sources = [
    '/images/한글 바닥 & 100%.JPG',
    '/images/%ED%95%9C%EA%B8%80%20%26%20100%25%23%3F.jpg',
    `${storage}한글 바닥 & 100%25%23%3F.png`,
    `${pinned}한글 바닥 & 100%25%23%3F.webp`,
  ];
  for (const source of sources) {
    const canonical = source.startsWith('/') ? new URL(source, origin).pathname : new URL(source).href;
    const props = getResponsiveImageProps(source, { enabled: true, widths: [384, 640], quality: 90 });
    for (const candidate of [props.src, ...props.srcSet.split(', ').map(item => item.split(' ')[0])]) {
      const url = new URL(candidate, origin);
      assert.equal(url.pathname, '/_vercel/image');
      assert.equal(url.searchParams.get('url'), canonical, source);
      assert.deepEqual([...url.searchParams.keys()], ['url', 'w', 'q']);
      assert.equal(url.hash, '');
    }
  }
});

test('generated candidates are sorted, unique, allow-listed and retain caller sizes', () => {
  const props = getResponsiveImageProps('/images/a.jpg', {
    enabled: true, widths: [1600, 384, 123, 640, 384, '828', -1],
    quality: 90, sizes: '(max-width: 679px) 100vw, 33vw',
  });
  assert.equal(props.sizes, '(max-width: 679px) 100vw, 33vw');
  assert.deepEqual(props.srcSet.split(', ').map(candidate => {
    const [url, descriptor] = candidate.split(' ');
    const params = new URL(url, origin).searchParams;
    assert.equal(params.get('q'), '90');
    assert.equal(descriptor, `${params.get('w')}w`);
    return Number(params.get('w'));
  }), [384, 640, 1600]);
  assert.equal(new URL(props.src, origin).searchParams.get('w'), '640');
  const small = getResponsiveImageProps('/images/a.jpg', { enabled: true, widths: [96, 192], quality: 100 });
  assert.equal(new URL(small.src, origin).searchParams.get('w'), '192');
  assert.equal(new URL(small.src, origin).searchParams.get('q'), '85');
  for (const widths of [[], [123, -1, '640']]) {
    assert.deepEqual(getResponsiveImageProps('/images/a.jpg', { enabled: true, widths }), { src: '/images/a.jpg' });
  }
});

test('Vercel permits every emitted dimension, quality and accepted source including uppercase extensions', () => {
  assert.deepEqual(config.images.sizes, IMAGE_WIDTHS);
  assert.deepEqual(config.images.qualities, IMAGE_QUALITIES);
  assert.deepEqual(config.images.formats, ['image/webp']);
  assert.equal(config.images.dangerouslyAllowSVG, false);
  for (const [, canonical] of accepted) {
    const url = new URL(canonical, origin);
    const patterns = canonical.startsWith('/') ? config.images.localPatterns : config.images.remotePatterns;
    assert(patterns.some(pattern =>
      (!pattern.protocol || pattern.protocol === url.protocol.slice(0, -1)) &&
      (!pattern.hostname || new RegExp(pattern.hostname).test(url.hostname)) &&
      (pattern.port === undefined || pattern.port === url.port) &&
      new RegExp(pattern.pathname).test(url.pathname) && pattern.search === url.search
    ), canonical);
  }
});

test('the generic unavailable-route rewrite leaves the native image endpoint untouched', () => {
  const fallback = config.rewrites.find(rewrite => rewrite.destination === '/route-unavailable' && rewrite.source.includes('(?!'));
  assert(fallback, 'expected the existing generic fallback rewrite');
  const matcher = new RegExp(`^${fallback.source}$`);
  assert.equal(matcher.test('/_vercel/image'), false);
  assert.equal(matcher.test('/samplebooks'), false);
  assert.equal(matcher.test('/images/a.jpg'), false);
  assert.equal(matcher.test('/unknown-route-for-test'), true);
});

// Compile the actual component and its actual local helper for each Vite mode.
// React remains external so SSR uses the same hook dispatcher as the component.
const require = createRequire(import.meta.url);
function loadImageComponent(production) {
  function compile(relativePath, moduleRequire, loader = 'js') {
    const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8');
    const result = transformSync(source, {
      loader, format: 'cjs', define: { 'import.meta.env': JSON.stringify({ PROD: production }) },
    });
    const module = { exports: {} };
    new Function('require', 'module', 'exports', result.code)(moduleRequire, module, module.exports);
    return module.exports;
  }
  const helper = compile('../src/utils/responsiveImage.js', require);
  return compile('../src/components/ui/ResponsiveImage.jsx', id =>
    id === '../../utils/responsiveImage' ? helper : require(id), 'jsx').default;
}
const ProductionImage = loadImageComponent(true);
const DevelopmentImage = loadImageComponent(false);
function imageAttributes(Component, props) {
  const html = renderToStaticMarkup(React.createElement(Component, props));
  const tag = html.match(/<img\b[^>]*>/)?.[0];
  assert(tag, html);
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [
    name, value.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'),
  ]));
}

test('production SSR renders responsive candidates and preserves alt, loading, priority and layout props', () => {
  const attributes = imageAttributes(ProductionImage, {
    src: '/images/한글 바닥.jpg', alt: '바닥 표지 & 색상', loading: 'lazy', fetchPriority: 'low',
    widths: [384, 640, 828], quality: 90, sizes: '(max-width: 679px) 100vw, 33vw',
    width: 420, height: 560, className: 'samplebook-cover', style: { objectFit: 'contain' },
  });
  const expected = getResponsiveImageProps('/images/한글 바닥.jpg', {
    enabled: true, widths: [384, 640, 828], quality: 90, sizes: '(max-width: 679px) 100vw, 33vw',
  });
  assert.equal(attributes.src, expected.src);
  assert.equal(attributes.srcSet, expected.srcSet);
  assert.equal(attributes.sizes, expected.sizes);
  assert.equal(attributes.alt, '바닥 표지 & 색상');
  assert.equal(attributes.loading, 'lazy');
  assert.equal(attributes.fetchPriority, 'low');
  assert.equal(attributes.decoding, 'async');
  assert.equal(attributes.width, '420');
  assert.equal(attributes.height, '560');
  assert.equal(attributes.class, 'samplebook-cover');
  assert.equal(attributes.style, 'object-fit:contain');
  for (const internal of ['widths', 'quality', 'optimize']) assert.equal(attributes[internal], undefined);
  const hero = imageAttributes(ProductionImage, { src: '/images/hero.webp', alt: '', loading: 'eager', fetchPriority: 'high', decoding: 'sync' });
  assert.equal(hero.loading, 'eager');
  assert.equal(hero.fetchPriority, 'high');
  assert.equal(hero.decoding, 'sync');
  assert.equal(hero.alt, '');
});

test('explicit case-photo variants and their sizes remain unchanged in both modes', () => {
  const props = {
    src: '/images/case-original.jpg', srcSet: '/images/case-384.webp 384w, /images/case-828.webp 828w',
    sizes: '(max-width: 679px) 100vw, 50vw', alt: '시공 사진', loading: 'lazy',
  };
  for (const Component of [ProductionImage, DevelopmentImage]) {
    const attributes = imageAttributes(Component, props);
    for (const key of ['src', 'srcSet', 'sizes', 'alt', 'loading']) assert.equal(attributes[key], props[key]);
    assert.doesNotMatch(attributes.srcSet, /_vercel/);
  }
});

test('development, opted-out and unapproved images preserve their raw source without optimizer attributes', () => {
  const sources = ['/images/한글 바닥.jpg', '/images/vector.svg', `${storage}a.jpg?token=secret`];
  for (const source of sources) {
    assert.deepEqual(getResponsiveImageProps(source, { enabled: false }), { src: source });
    for (const [Component, extra] of [[DevelopmentImage, {}], [ProductionImage, { optimize: false }]]) {
      const attributes = imageAttributes(Component, { src: source, alt: '원본', sizes: '50vw', ...extra });
      assert.equal(attributes.src, source);
      assert.equal(attributes.srcSet, undefined);
      assert.equal(attributes.sizes, undefined);
    }
  }
  const signed = imageAttributes(ProductionImage, { src: `${storage}a.jpg?token=secret`, alt: '권한 이미지' });
  assert.equal(signed.src, `${storage}a.jpg?token=secret`);
  assert.equal(signed.srcSet, undefined);
});
