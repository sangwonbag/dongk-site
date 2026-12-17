import { catalogRoutes } from './maruCatalogPages.mjs';
import { GUIDE_ARTICLES } from '../src/data/guideData.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const BASE_URL = 'https://dkfloor.co.kr';

function xmlEscape(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function run() {
  console.log('[Sitemap] Generating automated sitemap.xml...');

  const today = new Date().toISOString().split('T')[0];

  // Static Public Routes
  const staticRoutes = [
    { url: '/', priority: '1.0', changefreq: 'daily' },
    { url: '/materials', priority: '0.9', changefreq: 'daily' },
    { url: '/samplebooks', priority: '0.9', changefreq: 'weekly' },
    { url: '/cases', priority: '0.8', changefreq: 'weekly' },
    { url: '/guide', priority: '0.9', changefreq: 'daily' },
    ...Object.keys(GUIDE_ARTICLES).map(slug => ({
      url: `/guide/${slug}`, priority: '0.8', changefreq: 'weekly'
    })),
    { url: '/estimate', priority: '0.8', changefreq: 'monthly' },
    { url: '/privacy-policy', priority: '0.5', changefreq: 'yearly' },
    { url: '/terms-of-service', priority: '0.5', changefreq: 'yearly' },
    { url: '/refund-policy', priority: '0.5', changefreq: 'yearly' },
    { url: '/cookie-policy', priority: '0.5', changefreq: 'yearly' },
  ];

  // Load generated materials dataset
  const materialsFilePath = path.join(rootDir, 'src', 'data', 'generatedMaterials.js');
  let materials = [];

  if (fs.existsSync(materialsFilePath)) {
    try {
      const mod = await import(`file://${materialsFilePath}`);
      materials = mod.generatedMaterials || mod.materials || [];
    } catch (e) {
      console.warn('[Sitemap] Failed to import generatedMaterials.js:', e.message);
    }
  }

  // Fallback to materials.db.js if empty
  if (materials.length === 0) {
    const dbFilePath = path.join(rootDir, 'src', 'data', 'materials.db.js');
    if (fs.existsSync(dbFilePath)) {
      try {
        const mod = await import(`file://${dbFilePath}`);
        materials = mod.materials || [];
      } catch (e) {
        console.warn('[Sitemap] Failed to import materials.db.js:', e.message);
      }
    }
  }

  console.log(`[Sitemap] Found ${materials.length} product materials.`);

  const materialUrls = [];
  const seenIds = new Set();

  for (const item of materials) {
    // Match the canonical URL used by product HTML and the React detail page.
    const rawId = item.id || item.slug || item.code;
    if (!rawId || seenIds.has(String(rawId))) continue;
    seenIds.add(String(rawId));

    const itemLastMod = item.updated_at
      ? new Date(item.updated_at).toISOString().split('T')[0]
      : today;

    const encodedId = encodeURIComponent(String(rawId));
    materialUrls.push({
      url: `/materials/${encodedId}`,
      lastmod: itemLastMod,
      priority: '0.7',
      changefreq: 'weekly'
    });
  }

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  // Static URLs
  for (const route of staticRoutes) {
    xml += `  <url>\n`;
    xml += `    <loc>${xmlEscape(BASE_URL + route.url)}</loc>\n`;
    xml += `    <lastmod>${today}</lastmod>\n`;
    xml += `    <changefreq>${route.changefreq}</changefreq>\n`;
    xml += `    <priority>${route.priority}</priority>\n`;
    xml += `  </url>\n`;
  }

  // Material Detail URLs
  for (const route of materialUrls) {
    xml += `  <url>\n`;
    xml += `    <loc>${xmlEscape(BASE_URL + route.url)}</loc>\n`;
    xml += `    <lastmod>${route.lastmod}</lastmod>\n`;
    xml += `    <changefreq>${route.changefreq}</changefreq>\n`;
    xml += `    <priority>${route.priority}</priority>\n`;
    xml += `  </url>\n`;
  }

  // Catalog HTML only. Never submit PDF files, viewer queries or alias URLs.
  const builtDist = path.join(rootDir, 'dist');
  const seenRoutes = new Set([...staticRoutes, ...materialUrls].map(route => route.url));
  for (const route of catalogRoutes) {
    if (seenRoutes.has(route.url)) throw new Error(`Duplicate sitemap URL: ${route.url}`);
    const output = path.join(builtDist, route.url.slice(1) + '.html');
    if (!fs.existsSync(output)) throw new Error(`Missing catalog HTML: ${route.url}. Run prerender first.`);
    const body = fs.readFileSync(output, 'utf8');
    if (!body.includes(`rel="canonical" href="${BASE_URL + route.url}"`)) {
      throw new Error(`Wrong catalog canonical: ${route.url}`);
    }
    seenRoutes.add(route.url);
    xml += `  <url>\n    <loc>${xmlEscape(BASE_URL + route.url)}</loc>\n`;
    // verifiedAt is an asset verification date, not necessarily an HTML lastmod.
    xml += `    <changefreq>${route.changefreq}</changefreq>\n    <priority>${route.priority}</priority>\n  </url>\n`;
  }

  xml += `</urlset>\n`;

  // Vite copies public/ before postbuild. Update dist/ too, or the deployed sitemap can stay stale.
  const sitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
  fs.writeFileSync(sitemapPath, xml, 'utf8');
  const distDir = path.join(rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), xml, 'utf8');
  }

  console.log(`[Sitemap] Successfully wrote ${staticRoutes.length + materialUrls.length + catalogRoutes.length} URLs to public/sitemap.xml and dist/sitemap.xml`);
}

run().catch(err => {
  console.error('[Sitemap Error]:', err);
  process.exit(1);
});
