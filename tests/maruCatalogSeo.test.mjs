import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sampleBooks } from '../src/data/samplebooks.db.js';
import { collectMaruCatalogs, isIndexableMaruCatalog, maruCatalogPath, MARU_CATALOG_HUB } from '../src/utils/maruCatalogSeo.js';
import { catalogs, catalogRoutes, catalogDetailHtml, catalogHubHtml, writeCatalogPages, reviewedFacts } from '../scripts/maruCatalogPages.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = 'https://dkfloor.co.kr';
const routeSet = new Set(catalogRoutes.map(r => r.url));
function assertPage(html, route) {
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.ok(html.includes(`rel="canonical" href="${site}${route}"`));
  assert.equal((html.match(/<h1>/g) || []).length, 1);
  assert.ok(html.includes('content="index, follow"'));
  const data = html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1];
  assert.ok(JSON.parse(data)['@graph'].length >= 2);
  assert.doesNotMatch(html, /<script[^>]+src=/);
}
test('2026-12-14 catalog cohort: 28 unique stable IDs, 14/9/5 brand distribution', () => {
  const cohort = catalogs.filter(b => b.verifiedAt === '2026-12-14');
  assert.equal(cohort.length, 28);
  assert.deepEqual(Object.fromEntries(['구정','이건','동화'].map(b => [b, cohort.filter(c => c.brand === b).length])), {'구정':14,'이건':9,'동화':5});
  assert.equal(routeSet.size, catalogs.length + 1);
  assert.equal(new Set(catalogs.map(b => b.pdf)).size, catalogs.length);
  assert.equal(collectMaruCatalogs(sampleBooks).length, catalogs.length);
  for (const book of catalogs) assert.ok(isIndexableMaruCatalog(book));
});
test('invalid identities, external/unverified PDFs, duplicate routes do not leak', () => {
  const b = catalogs[0];
  for (const bad of [
    { ...b, id: '../unknown' }, { ...b, pdf: 'https://other.test/a.pdf' },
    { ...b, catalogStatus: 'unverified' }, { ...b, pdfPages: 0 },
    { ...b, title: '' }, { ...b, verifiedAt: '2026-02-31' },
    { ...b, catalogUrl: '/else.pdf' }
  ]) assert.equal(maruCatalogPath(bad), null);
  assert.throws(() => collectMaruCatalogs([b, b]), /Duplicate/);
  assert.throws(() => collectMaruCatalogs([b, { ...b, id: 'different' }]), /Duplicate/);
  assert.throws(() => collectMaruCatalogs([b, { ...b, id: '../unknown' }]), /Invalid/);
});
test('all catalog HTML pages: unique title, body, canonical, real PDF/cover links and hub crawl links', () => {
  const hub = catalogHubHtml();
  assertPage(hub, MARU_CATALOG_HUB);
  const titles = new Set();
  for (const b of catalogs) {
    const route = maruCatalogPath(b), html = catalogDetailHtml(b);
    assertPage(html, route);
    assert.ok(hub.includes(`href="${route}"`));
    assert.ok(html.includes(`href="${b.pdf}"`));
    assert.ok(html.includes(`src="${b.cover}"`));
    assert.ok(html.includes(`${b.pdfPages}쪽`));
    assert.ok(html.includes(b.verifiedAt));
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(!titles.has(title));
    titles.add(title);
  }
});
test('HTML escapes text and safely serializes JSON-LD', () => {
  const html = catalogDetailHtml({...catalogs[0], title:'<script>x</script>', description:'a & b " <img>'});
  assert.doesNotMatch(html, /<script>x<\/script>|<img>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /a &amp; b/);
});
function makeFixtureAssets(dist) {
  for (const b of catalogs) {
    for (const asset of [b.pdf, b.cover]) {
      const out = path.join(dist, asset.slice(1));
      fs.mkdirSync(path.dirname(out), {recursive:true});
      // Synthetic magic bytes ONLY to exercise build routing. Not real or valid documents.
      fs.writeFileSync(out, asset.endsWith('.pdf') ? Buffer.from('%PDF-1.7\nfixture') : Buffer.from([255,216,255,224,0,0]));
    }
  }
}
test('asset guard rejects missing/wrong type before page writing', () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(),'dk-catalog-assets-'));
  try {
    assert.throws(() => writeCatalogPages(dist), /Missing built catalog asset/);
    assert.ok(!fs.existsSync(path.join(dist,'maru-catalogs.html')));
    makeFixtureAssets(dist);
    fs.writeFileSync(path.join(dist,catalogs[0].pdf.slice(1)), '<html>wrong response</html>');
    assert.throws(() => writeCatalogPages(dist), /Invalid built catalog asset/);
  } finally { fs.rmSync(dist,{recursive:true,force:true}); }
});
test('real postbuild scripts integrate with fixture dist/assets; no sitemap PDF/alias entries', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),'dk-catalog-postbuild-'));
  try {
    for (const rel of [
      'scripts/lib/seoCatalog.mjs', 'scripts/lib/seoHtml.mjs', 'scripts/lib/productIndex.mjs', 'scripts/lib/knowledgePages.mjs', 'scripts/lib/knowledgeCases.mjs', 'scripts/prepareSeoCatalog.mjs',
      'public/knowledge-assets/knowledge.css', 'public/knowledge-assets/calculators.mjs', 'public/knowledge-assets/lookup.mjs', 'src/data/wallpaper.js', 'src/utils/guideQuantity.mjs',
      'src/config/categoryConfig.js', 'src/utils/uniCatalogSpecs.js', 'src/utils/seoDisplayName.js', 'src/utils/constructionCaseMatcher.js', 'src/data/fineoUniqueMaterials.generated.js', 'src/data/companyConfig.js', 'src/data/localBusinessSeo.js', 'src/data/quoteSearchSeo.mjs', 'src/data/seoCanonicalProduct.mjs',
      'scripts/generateSitemap.mjs','scripts/prerender.mjs','scripts/maruCatalogPages.mjs','src/data/guideData.js','src/data/buyingGuides.js','src/data/samplebooks.db.js','src/data/maruCatalogReviewedFacts.js','src/utils/maruCatalogSeo.js']) {
      const dest = path.join(temp,rel); fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.copyFileSync(path.join(repo,rel),dest);
    }
    fs.writeFileSync(path.join(temp,'package.json'),'{"type":"module"}');
    const dist = path.join(temp,'dist');
    fs.mkdirSync(dist); fs.mkdirSync(path.join(temp,'public'),{recursive:true});
    fs.writeFileSync(path.join(dist,'index.html'), '<!doctype html><html lang="ko"><head><title>Home</title></head><body><div id="root"></div></body></html>');
    // Use local catalog fixtures without network access.
    fs.writeFileSync(path.join(temp,'src/data/materials.db.js'), 'export const materials = [{id:"test-id",code:"TX123",name:"test",brand:"KCC",category:"데코타일"}]');
    makeFixtureAssets(dist);
    const options = { cwd: temp, env: { PATH: process.env.PATH, SEO_CATALOG_MODE: 'local' } };
    execFileSync(process.execPath, ['scripts/prepareSeoCatalog.mjs'], options);
    execFileSync(process.execPath,['scripts/prerender.mjs'],options);
    execFileSync(process.execPath,['scripts/generateSitemap.mjs'],options);
    const xml = fs.readFileSync(path.join(dist,'sitemap.xml'),'utf8');
    assert.equal(xml,fs.readFileSync(path.join(temp,'public/sitemap.xml'),'utf8'));
    const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
    assert.equal(urls.length,new Set(urls).size);
    const details = urls.filter(u => u.startsWith(site+MARU_CATALOG_HUB));
    assert.equal(details.length,catalogs.length+1);
    assert.ok(urls.includes(site+'/materials/test-id'));
    assert.equal(urls.filter(url => url.startsWith(site + '/materials/yuseong-fineo-unique-')).length, 82);
    assert.ok(urls.includes(site+'/guide/wood-floor-comparison'));
    assert.ok(urls.includes(site+'/samplebooks'));
    assert.ok(urls.includes(site+'/knowledge/brands/kcc'));
    assert.ok(urls.includes(site+'/knowledge/calculators/wallpaper'));
    assert.ok(fs.readFileSync(path.join(dist,'knowledge/brands/kcc.html'),'utf8').includes('/materials/test-id'));
    assert.ok(!urls.some(u => /\.pdf|bookId=|\.html$/.test(u)));
    for (const route of routeSet) assertPage(fs.readFileSync(path.join(dist,route.slice(1)+'.html'),'utf8'),route);
    for (const rel of ['index.html','samplebooks/index.html']) {
      assert.ok(!fs.readFileSync(path.join(dist,rel),'utf8').includes('href="/maru-catalogs"'),rel);
    }
    for (const rel of ['guide/index.html','guide/wood-floor-comparison/index.html']) {
      assert.ok(fs.readFileSync(path.join(dist,rel),'utf8').includes('href="/maru-catalogs"'),rel);
    }
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
test('SPA catch-all regex excludes catalog namespace and samplebooks; existing recovery and API behavior preserved', () => {
  const config = JSON.parse(fs.readFileSync(path.join(repo,'vercel.json'),'utf8'));
  const fallback = new RegExp('^'+config.rewrites.find(r => r.source.includes('?!')).source+'$');
  assert.equal(config.cleanUrls,true);
  assert.equal(config.trailingSlash,false);
  for (const route of [...routeSet,'/samplebooks','/guide','/guide/wood-floor-comparison','/maru-catalogs/not-real','/product-index','/product-index/decotile','/knowledge','/knowledge/brands/kcc','/knowledge/not-real','/knowledge-assets/calculators.mjs','/api/contact','/samplebook-assets/maru/fake.pdf']) assert.equal(fallback.test(route),false,route);
  for (const route of ['/login','/reset-password','/operator/password','/cart']) assert.equal(fallback.test(route),true,route);
  assert.ok(config.headers.some(h => h.source === '/operator/password' && h.headers.some(x => x.key === 'X-Robots-Tag' && x.value === 'noindex, nofollow')));
});

test('optional phase 2 PDF headers are exactly the indexed assets, never HTML or other categories', () => {
  const config = JSON.parse(fs.readFileSync(path.join(repo,'vercel.json'),'utf8'));
  const rules = config.headers.filter(h => h.source.startsWith('/samplebook-assets/maru/'));
  if (!rules.length) return; // phase 1 deliberately preserves PDF indexing
  assert.equal(rules.length, catalogs.length);
  assert.deepEqual(new Set(rules.map(h => h.source)), new Set(catalogs.map(b => b.pdf)));
  for (const h of rules) assert.ok(h.headers.some(x => x.key === 'X-Robots-Tag' && x.value === 'noindex'));
});

test('optional source facts must have exact PDF-page references (no out-of-range or duplicates)', () => {
  const b = catalogs[0];
  const row = {label:'fixture label',value:'fixture value',page:1};
  assert.deepEqual(reviewedFacts(b,{[b.id]:[row]}),[row]);
  assert.throws(() => reviewedFacts(b,{[b.id]:[{...row,page:b.pdfPages+1}]}),/Invalid reviewed PDF fact/);
  assert.throws(() => reviewedFacts(b,{[b.id]:[row,row]}),/Duplicate/);
});
