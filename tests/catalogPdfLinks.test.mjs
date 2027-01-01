import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { transformSync } from 'esbuild';
import { sampleBooks } from '../src/data/samplebooks.db.js';
import { getAutoMatchedCover, safeEncodeURI, getOriginalPdfLink, getOptimizedPdfLink, getSampleBookTarget } from '../src/utils/samplebookResolver.js';
const by = id => sampleBooks.find(b => b.id === id);
const origin = 'https://dkfloor.co.kr';

test('new PDF links are explicit, safe, and do not replace image viewers', () => {
  assert.equal(new Set(sampleBooks.map(b => b.id)).size, sampleBooks.length);
  const ids = ['lx-xcomfort-2025','lx-unhaengmok-2025','lx-jiajayeonae-2026','lx-jiasorijam-2025','lx-botanic-2025','lx-prestige-2025','lx-housestyle-2025','lx-house-2025','lx-jiasarang-2025','noxo-ecohome-2000','noxo-orchid-3000','noxo-prime-1500','yuseong-fineo-deluxe','kcc-senstyle-trendy-2025','nox-setagrip','hansol-sb-strong'];
  for (const id of ids) {
    const b = by(id);
    assert(b, id);
    const link = getOriginalPdfLink(b);
    assert(link, id);
    assert.equal(new URL(link.url, origin).protocol, 'https:');
    assert.equal(getSampleBookTarget(b).isVerified, true);
  }
  for (const id of ['lx-botanic-2025','lx-prestige-2025','lx-housestyle-2025','lx-house-2025','kcc-senstyle-trendy-2025']) assert.equal(getSampleBookTarget(by(id)).type, 'internal_pages');
  const combinedLabel = getOriginalPdfLink(by('lx-jiasarang-2025')).label;
  assert.match(combinedLabel, /3\.2T\/2\.7T/);
  assert.doesNotMatch(combinedLabel, /제외/);
});

test('reviewed LX editions use site-hosted PDF originals with complete page counts', () => {
  const editions = [
    ['lx-xcomfort-2025', 29], ['lx-unhaengmok-2025', 17],
    ['lx-jiasarang-2025', 23], ['lx-jiasorijam-2025', 29],
    ['lx-jiajayeonae-2026', 29], ['lx-botanic-2025', 44],
    ['lx-prestige-2025', 22], ['lx-house-2025', 27],
    ['lx-housestyle-2025', 25],
  ];
  const urls = new Set();
  for (const [id, pageCount] of editions) {
    const book = by(id);
    const link = getOriginalPdfLink(book);
    assert(link, id);
    assert.match(link.url, /^\/samplebook-assets\/lx\/[^/?#]+\.pdf$/, id);
    assert.equal(new URL(link.url, origin).origin, origin, id);
    assert.equal(book.pdfPages, pageCount, id);
    assert.match(link.label, new RegExp(`\\(${pageCount}쪽\\)`), id);
    urls.add(link.url);
  }
  assert.equal(urls.size, editions.length);
});

test('five previously text-only samplebooks have explicit site-hosted covers', () => {
  for (const id of ['nox-setagrip', 'daejin-decoria-tile-2024', 'hansol-sb-strong', 'hansol-sb-stone-vol4', 'hansol-ultrastrong']) {
    const book = by(id);
    assert(book.cover, id);
    const cover = getAutoMatchedCover(book);
    assert.match(cover, /^\/(?!\/)/, id);
    const parsed = new URL(cover, origin);
    assert.equal(parsed.origin, origin, id);
    assert.match(parsed.pathname, /\.(?:jpe?g|png|webp)$/i, id);
  }
});

test('do not expose legacy placeholders or listing-only sources as PDF', () => {
  assert.equal(getOriginalPdfLink(by('lx-new-chungmac-2025')), null);
  for (const id of ['daejin-decoria-tile-2024','hansol-sb-stone-vol4','hansol-ultrastrong','yuseong-pione-modern2']) {
    assert.equal(getOriginalPdfLink(by(id)), null, id);
    assert.equal(getSampleBookTarget(by(id)).type, 'official_page');
  }
  for (const pdf of ['javascript:alert(1)','//evil.example','https://a:b@example.com/a.pdf']) {
    assert.equal(getOriginalPdfLink({ pdf, pdfCheckMethod:'manufacturer_pdf_content' }), null);
  }
  assert.equal(getSampleBookTarget(by('kdf-unideco-2023')).type, 'pdf');
  assert.equal(getSampleBookTarget(by('igun-collection')).type, 'pdf');
});

const optimizedBook = {
  pdf: '/samplebook-assets/lx/original-ab12.pdf',
  pdfLabel: '3.2T/2.7T 통합 원본 PDF 보기 (27쪽)',
  pdfCheckMethod: 'manufacturer_pdf_content',
  pdfPages: 27,
  pdfBytes: 125_800_000,
  pdfOptimized: '/samplebook-assets/optimized/mobile-ab12.pdf',
  pdfOptimizedBytes: 8_200_000,
  pdfOptimizedPages: 27,
  pdfOptimizedCheckMethod: 'content_preserving_optimization',
  pages: ['/samplebook-assets/pages/cover.jpg'],
};

test('verified fast PDF copies expose decimal MB size and preserve the original and page viewer', () => {
  assert.deepEqual(getOptimizedPdfLink(optimizedBook), {
    url: '/samplebook-assets/optimized/mobile-ab12.pdf',
    label: '빠른 PDF 보기 (27쪽 · 8.2MB)',
  });
  assert.deepEqual(getOriginalPdfLink(optimizedBook), {
    url: optimizedBook.pdf,
    label: optimizedBook.pdfLabel,
  });
  assert.equal(getSampleBookTarget(optimizedBook).type, 'internal_pages');
  assert.match(getOptimizedPdfLink({ ...optimizedBook, pdfOptimizedBytes: 8_260_000 }).label, /8\.3MB/);
  assert(getOptimizedPdfLink({ ...optimizedBook, pdfBytes: undefined }), 'original size is optional display metadata');
});

test('fast PDF labels preserve a reviewed collection prefix and ignore empty overrides', () => {
  assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfOptimizedLabel: '빠른 종합 PDF 보기' }).label,
    '빠른 종합 PDF 보기 (27쪽 · 8.2MB)');
  for (const pdfOptimizedLabel of ['', '   ', null, 123]) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfOptimizedLabel }).label,
      '빠른 PDF 보기 (27쪽 · 8.2MB)');
  }
});

test('fast PDF copies require a valid original, verification metadata and an identical positive page count', () => {
  for (const book of [null, undefined, {}, { ...optimizedBook, pdf: undefined }]) {
    assert.equal(getOptimizedPdfLink(book), null);
  }
  for (const pdf of ['javascript:alert(1)', '//evil.example/a.pdf', 'http://example.com/a.pdf', 'https://user:pass@example.com/a.pdf']) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdf }), null, pdf);
  }
  assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfCheckMethod: undefined, pages: [] }), null);
  for (const pdfOptimizedCheckMethod of [undefined, '', 'manufacturer_pdf_content']) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfOptimizedCheckMethod }), null);
  }
  for (const pdfOptimizedBytes of [undefined, 0, -1, 1.5, '8200000', Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfOptimizedBytes }), null, String(pdfOptimizedBytes));
  }
  for (const pdfOptimizedPages of [undefined, 0, -1, 26, 28, 27.5, '27']) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfOptimizedPages }), null, String(pdfOptimizedPages));
  }
  for (const pdfPages of [undefined, 0, -1, 27.5, '27']) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfPages }), null, String(pdfPages));
  }
});

test('fast PDF links stay inside the dedicated same-site folder', () => {
  for (const pdfOptimized of [
    undefined, '', 'javascript:alert(1)', '//evil.example/fast.pdf',
    'https://dkfloor.co.kr/samplebook-assets/optimized/fast.pdf',
    '/samplebook-assets/lx/fast.pdf', '/samplebook-assets/optimized/sub/fast.pdf',
    '/samplebook-assets/optimized/../original.pdf',
    '/samplebook-assets/optimized/%2e%2e%2foriginal.pdf',
    '/samplebook-assets/optimized/fast.pdf?redirect=elsewhere',
    '/samplebook-assets/optimized/fast.pdf#page=2',
    '/samplebook-assets/optimized/fast\\other.pdf',
    '/samplebook-assets/optimized/fast.svg',
    ' /samplebook-assets/optimized/fast.pdf',
    '/samplebook-assets/optimized/fast.pdf\n',
  ]) {
    assert.equal(getOptimizedPdfLink({ ...optimizedBook, pdfOptimized }), null, String(pdfOptimized));
  }
  const link = getOptimizedPdfLink(optimizedBook);
  assert.equal(new URL(link.url, origin).origin, origin);
});

test('books without reviewed fast copies retain their original PDF behavior', () => {
  const book = { ...optimizedBook, pdfOptimized: undefined };
  assert.equal(getOptimizedPdfLink(book), null);
  assert.deepEqual(getOriginalPdfLink(book), { url: book.pdf, label: book.pdfLabel });
  const legacy = { ...optimizedBook, pdfCheckMethod: undefined };
  assert(getOriginalPdfLink(legacy));
  assert(getOptimizedPdfLink(legacy), 'existing verified page-viewer originals remain supported');
});

test('samplebook cards retain both PDF anchors and isolate their interactions', () => {
  const source = readFileSync(new URL('../src/components/samplebook/SampleBookCard.jsx', import.meta.url), 'utf8');
  const compiled = transformSync(source, { loader: 'jsx', format: 'cjs' });
  const require = createRequire(import.meta.url);
  // Keep the real PDF helpers; unrelated navigation/share elements stay opaque.
  const dependencies = new Map([
    ['react', require('react')], ['react-router-dom', { Link: () => null }],
    ['lucide-react', { ArrowUpRight: () => null }], ['./SampleBookCard.css', {}],
    ['../../utils/samplebookResolver', { getAutoMatchedCover, safeEncodeURI, getSampleBookTarget, getOriginalPdfLink, getOptimizedPdfLink }],
    ['../../utils/brandUtils', { getComputedBrand: book => book.brand }],
    ['../../utils/maruCatalogSeo', { maruCatalogPath: () => null }],
    ['./SharedSamplebookControls', { SamplebookToggle: () => null }],
    ['../ui/ResponsiveImage', () => null],
  ]);
  const cardRequire = name => {
    assert(dependencies.has(name), `Unexpected card dependency: ${name}`);
    return dependencies.get(name);
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled.code)(cardRequire, module, module.exports);
  const Card = module.exports.default;
  const book = { ...optimizedBook, id: 'test-catalog', title: '3.2T/2.7T 통합 카탈로그', brand: 'LX', category: '장판', cover: '/cover.jpg' };
  const links = [];
  const visit = node => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    if (node.type === 'a' && node.props.className?.split(' ').includes('sb-original-pdf')) links.push(node);
    visit(node.props?.children);
  };
  const text = node => Array.isArray(node) ? node.map(text).join('') : node == null ? '' : typeof node === 'object' ? text(node.props?.children) : String(node);
  visit(Card({ book, onClick: () => assert.fail('PDF links must not open the card viewer') }));
  assert.equal(links.length, 2);
  assert.equal(links[0].props.href, book.pdfOptimized);
  assert.match(text(links[0]), /빠른 PDF 보기 \(27쪽 · 8\.2MB\)/);
  assert.equal(links[0].props.title, `${book.title} · ${getOptimizedPdfLink(book).label}`);
  assert.equal(links[1].props.href, book.pdf);
  assert.equal(links[1].props.title, book.pdfLabel);
  assert.match(links[1].props.className, /sb-original-pdf-secondary/);
  assert.match(text(links[1]), /고화질 원본 \(125\.8MB\)/);
  let stopped = 0;
  for (const link of links) {
    assert.equal(link.props.target, '_blank');
    assert.equal(link.props.rel, 'noopener noreferrer');
    link.props.onClick({ stopPropagation: () => stopped++ });
    link.props.onKeyDown({ stopPropagation: () => stopped++ });
  }
  assert.equal(stopped, 4);
  links.length = 0;
  visit(Card({ book: { ...book, pdfOptimized: undefined }, onClick: () => {} }));
  assert.equal(links.length, 1);
  assert.equal(links[0].props.href, book.pdf);
  assert.match(text(links[0]), /3\.2T\/2\.7T 통합 원본 PDF 보기/);
});

test('every published fast-copy link matches verified binary parts and retains its original', () => {
  const assets = JSON.parse(readFileSync(new URL('../scripts/optimizedCatalogAssets.json', import.meta.url), 'utf8'));
  const mappedBooks = new Set();
  const outputs = new Set();
  assert.equal(assets.length, 14);
  for (const asset of assets) {
    assert(!outputs.has(asset.output), asset.id);
    outputs.add(asset.output);
    assert(asset.bytes < asset.originalBytes, `${asset.id}: fast copy must be smaller`);
    assert.equal(asset.linearized, true);
    let totalBytes = 0;
    const hash = createHash('sha256');
    asset.parts.forEach((part, index) => {
      const bytes = readFileSync(new URL(`../${part}`, import.meta.url));
      totalBytes += bytes.length;
      hash.update(bytes);
      if (index === 0) {
        assert(bytes.subarray(0, 5).equals(Buffer.from('%PDF-')), asset.id);
        assert(bytes.subarray(0, 2048).includes(Buffer.from('/Linearized')), asset.id);
      }
    });
    assert.equal(totalBytes, asset.bytes, asset.id);
    assert.equal(hash.digest('hex'), asset.sha256, asset.id);
    for (const id of asset.bookIds) {
      assert(!mappedBooks.has(id), id);
      mappedBooks.add(id);
      const book = by(id);
      assert(book, id);
      assert.equal(getOriginalPdfLink(book).url, asset.originalUrl, id);
      assert.equal(book.pdfBytes, asset.originalBytes, id);
      assert.equal(book.pdfPages, asset.pages, id);
      assert.equal(getOptimizedPdfLink(book).url, asset.output.replace(/^public/, ''), id);
      assert.equal(book.pdfOptimizedBytes, asset.bytes, id);
      assert.equal(book.pdfOptimizedPages, asset.pages, id);
      if (asset.id === 'nox-lvt-catalog') assert.match(getOptimizedPdfLink(book).label, /종합 PDF/);
    }
  }
  assert.equal(mappedBooks.size, 17);
  assert.deepEqual(new Set(sampleBooks.filter(getOptimizedPdfLink).map(book => book.id)), mappedBooks);
});
