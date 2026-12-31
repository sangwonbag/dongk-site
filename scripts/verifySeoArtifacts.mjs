import { GUIDE_ARTICLES } from '../src/data/guideData.js';
import { guideMeta, guideIndexMeta } from '../src/data/guideSeo.mjs';
import { comparePacks } from '../src/data/guidePacks.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { makeProductIndex, productPath } from './lib/productIndex.mjs';
import { loadSeoCatalog, getSeoProductKeys, createSeoStatus } from './lib/seoCatalog.mjs';
import { loadKnowledgeCases } from './lib/knowledgeCases.mjs';
import { htmlEscape, productOutputPath } from './lib/seoHtml.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');
const products = await loadSeoCatalog(rootDir);
const marker=JSON.parse(await fs.readFile(path.join(distDir,'seo-catalog-status.json'),'utf8'));
const snapshot=JSON.parse(await fs.readFile(path.join(rootDir,'.seo-build/catalog.json'),'utf8'));
assert.deepEqual(marker,createSeoStatus(snapshot,await loadKnowledgeCases(rootDir)));
assert.match(marker.databaseFingerprint,/^[a-f0-9]{64}$/);
assert.match(marker.publicCaseFingerprint,/^[a-f0-9]{64}$/);
const fallback=await fs.readFile(path.join(distDir,'route-unavailable','index.html'),'utf8');
assert.match(fallback,/name="robots" content="noindex, nofollow"/);
assert.doesNotMatch(fallback,/rel="canonical"/);
const xml = await fs.readFile(path.join(distDir, 'sitemap.xml'), 'utf8');
assert.equal(xml, await fs.readFile(path.join(rootDir, 'public/sitemap.xml'), 'utf8'));
const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1].replace(/&amp;/g, '&'));
const unique = new Set(urls);
assert.equal(unique.size, urls.length, 'Duplicate sitemap URLs');
const sitemapProducts = urls.filter(url => url.startsWith('https://dkfloor.co.kr/materials/'));
assert.equal(sitemapProducts.length, products.length, 'Sitemap and shared snapshot must contain identical product sets');
// The business identity and guide content must exist in initial crawler HTML.
const homeHtml = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
assert.match(homeHtml, /하남시 서하남로 37/);
assert.match(homeHtml, /02-487-9775/);
const homeLd = JSON.parse(homeHtml.match(/<script type="application\/ld\+json" data-seo="json-ld">([\s\S]*?)<\/script>/)[1]);
assert.equal(homeLd.telephone, '02-487-9775');
assert.equal(homeLd.address.addressLocality, '하남시');
const guides = Object.values(GUIDE_ARTICLES);
for (const g of [null, ...guides]) {
  const meta = g ? guideMeta(g) : guideIndexMeta(guides);
  const html = await fs.readFile(path.join(distDir, 'guide', g?.slug || '', 'index.html'), 'utf8');
  assert.ok(unique.has(meta.canonical), 'Missing guide in sitemap ' + meta.canonical);
  assert.ok(html.includes('rel="canonical" href="' + meta.canonical + '"'));
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1, meta.canonical);
  assert.ok(html.includes('<title>' + htmlEscape(meta.title) + '</title>'));
  const ld = html.match(/<script type="application\/ld\+json" data-seo="json-ld">([\s\S]*?)<\/script>/);
  assert.deepEqual(JSON.parse(ld[1]), meta.jsonLd);
  if (!g) continue;
  if (g.updated) {
    const start = xml.indexOf('<loc>' + meta.canonical + '</loc>');
    assert.ok(start >= 0 && xml.slice(start, xml.indexOf('</url>', start)).includes('<lastmod>' + g.updated + '</lastmod>'), g.slug);
  }
  assert.ok(html.includes(htmlEscape(g.aiSummary)), g.slug);
  for (const [label, url] of g.links || []) {
    if (url.startsWith('/guide/')) assert.ok(unique.has('https://dkfloor.co.kr' + url), label);
  }
  for (const row of comparePacks(g.packCodes || [])) {
    assert.ok(html.includes(row.path) && html.includes(row.quantity + '박스'), row.code);
  }
}
const knowledge = JSON.parse(await fs.readFile(path.join(rootDir,'.seo-build/knowledge-routes.json'),'utf8'));
const brandLinks=new Set();
for(const route of knowledge.routes){
  assert.ok(unique.has('https://dkfloor.co.kr'+route),'Missing knowledge route '+route);
  const body=await fs.readFile(path.join(distDir,route.slice(1)+'.html'),'utf8');
  assert.ok(body.includes('rel="canonical" href="https://dkfloor.co.kr'+route+'"'));
  assert.match(body,/<h1>[^]*?<\/h1>/);
  if(route.startsWith('/knowledge/brands/'))for(const m of body.matchAll(/href="(\/materials\/[^"]+)"/g))brandLinks.add(m[1]);
}
const publicProducts = JSON.parse(await fs.readFile(path.join(distDir,'knowledge-assets/products.json'),'utf8'));
assert.equal(publicProducts.length,products.length);
assert.ok(publicProducts.every(p=>Object.keys(p).every(k=>['id','brand','category','line','code','name','size','thickness'].includes(k))));
for(const p of products.filter(p=>String(p.brand||'').trim()))assert.ok(brandLinks.has(productPath(p.id)),'Missing brand link '+p.id);
console.log('[Knowledge verification]',JSON.stringify({routes:knowledge.routes.length,brands:knowledge.brands,visibleCases:knowledge.visibleCases,matchedCases:knowledge.matchedCases,brandLinkedProducts:brandLinks.size}));
const linked = new Set();
for(const p of makeProductIndex(products)){
  assert.ok(unique.has('https://dkfloor.co.kr'+p.route),'Product index missing from sitemap');
  const html=await fs.readFile(path.join(distDir,p.route.slice(1)+'.html'),'utf8');
  assert.ok(html.includes('rel="canonical" href="https://dkfloor.co.kr'+p.route+'"'));
  for(const item of p.items||[]){
    assert.ok(html.includes('href="'+htmlEscape(productPath(item.id))+'"'));
    linked.add(String(item.id));
  }
}
assert.equal(linked.size,products.length,'All canonical products must have crawlable links');
let aliases = 0;
for (const item of products) {
  const canonical = `https://dkfloor.co.kr/materials/${encodeURIComponent(item.id)}`;
  assert.ok(unique.has(canonical), `Missing sitemap URL: ${item.id}`);
  for (const key of getSeoProductKeys(item)) {
    const html = await fs.readFile(productOutputPath(distDir, key), 'utf8');
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1, `Canonical count: ${key}`);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`), `Canonical target: ${key}`);
    assert.match(html, /<h1>[^]*?<\/h1>/);
    if (item.code) assert.ok(html.includes(htmlEscape(item.code)), `Product code missing: ${key}`);
    assert.doesNotMatch(html, /name="robots" content="noindex/);
    const json = html.match(/<script type="application\/ld\+json" data-seo="json-ld">([\s\S]*?)<\/script>/);
    assert.ok(json, `Missing JSON-LD: ${key}`);
    const data = JSON.parse(json[1]);
    const product = data.find(row => row['@type'] === 'WebPage');
    assert.ok(product);
    assert.ok(!data.some(row=>row['@type']==='Product'), 'No invalid Product rich results');
    assert.equal(product.url, canonical);
    assert.equal(product.about.identifier, item.code || item.id);
    assert.equal(product.offers, undefined, 'No inferred public prices');
    aliases += key === item.id ? 0 : 1;
  }
}
const fineoModule = await import(pathToFileURL(path.join(rootDir, 'src/data/fineoUniqueMaterials.generated.js')).href);
const fineo = fineoModule.fineoUniqueMaterials;
let fineoIncluded = 0;
for (const item of fineo) {
  const match = products.find(product => product.id === item.id || product._seoAliases?.includes(item.id));
  // A future intentional DB deactivation must be reviewed separately. For the
  // current 82 active local products, every candidate is an acceptance criterion.
  assert.ok(match, `Fineo candidate missing or inactive; review before acceptance: ${item.id}`);
  fineoIncluded += 1;
}
for (const route of ['login', 'cart', 'checkout', 'orders', 'admin']) {
  assert.ok(!unique.has(`https://dkfloor.co.kr/${route}`), `Private route in sitemap: ${route}`);
  const html = await fs.readFile(path.join(distDir, route, 'index.html'), 'utf8');
  assert.match(html, /name="robots" content="noindex, nofollow"/);
}
console.log(JSON.stringify({ result: 'passed', canonicalProducts: products.length, aliasFiles: aliases,
  sitemapUrls: urls.length, fineoCandidates: fineo.length, fineoIncluded }, null, 2));
