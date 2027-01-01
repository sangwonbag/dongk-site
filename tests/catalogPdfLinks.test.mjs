import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleBooks } from '../src/data/samplebooks.db.js';
import { getAutoMatchedCover, getOriginalPdfLink, getSampleBookTarget } from '../src/utils/samplebookResolver.js';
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
