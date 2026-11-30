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

  // Static Public Routes (카테고리·브랜드·시공·가이드 포함, 관리자·회원·장바구니·결제·약관 제외)
  const staticRoutes = [
    { url: '/', priority: '1.0', changefreq: 'daily' },
    { url: '/materials', priority: '0.9', changefreq: 'daily' },
    { url: '/flooring', priority: '0.9', changefreq: 'weekly' },
    { url: '/decotile', priority: '0.95', changefreq: 'weekly' },
    { url: '/vinyl', priority: '0.95', changefreq: 'weekly' },
    { url: '/wood-flooring', priority: '0.9', changefreq: 'weekly' },
    { url: '/wallpaper', priority: '0.9', changefreq: 'weekly' },
    { url: '/carpet-tile', priority: '0.85', changefreq: 'weekly' },
    { url: '/accessories', priority: '0.8', changefreq: 'weekly' },
    { url: '/brands/kcc', priority: '0.9', changefreq: 'weekly' },
    { url: '/brands/dongshin', priority: '0.9', changefreq: 'weekly' },
    { url: '/brands/lx', priority: '0.9', changefreq: 'weekly' },
    { url: '/brands/jaeyoung', priority: '0.85', changefreq: 'weekly' },
    { url: '/brands/nox', priority: '0.85', changefreq: 'weekly' },
    { url: '/brands/hyundai', priority: '0.85', changefreq: 'weekly' },
    { url: '/brands/eagon', priority: '0.85', changefreq: 'weekly' },
    { url: '/brands/dongwha', priority: '0.85', changefreq: 'weekly' },
    { url: '/installation/decotile', priority: '0.9', changefreq: 'weekly' },
    { url: '/installation/vinyl', priority: '0.9', changefreq: 'weekly' },
    { url: '/samplebooks', priority: '0.85', changefreq: 'weekly' },
    { url: '/cases', priority: '0.9', changefreq: 'weekly' },
    { url: '/guide', priority: '0.9', changefreq: 'weekly' },
    { url: '/guide/flooring-types', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/vinyl-vs-decotile', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/flooring-price', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/apartment-flooring', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/commercial-flooring', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/pet-flooring', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/vinyl-thickness', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/decotile-quantity', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/entrance-decotile', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/diy-flooring', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/decotile-price', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/decotile-sizes', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/kcc-trendy-vs-pro', priority: '0.85', changefreq: 'monthly' },
    { url: '/guide/office-decotile', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/hospital-flooring', priority: '0.8', changefreq: 'monthly' },
    { url: '/guide/wholesale-guide', priority: '0.8', changefreq: 'monthly' },
    { url: '/estimate', priority: '0.8', changefreq: 'monthly' },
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

  xml += `</urlset>\n`;

  // Vite copies public/ before postbuild. Update dist/ too, or the deployed sitemap can stay stale.
  const sitemapPath = path.join(rootDir, 'public', 'sitemap.xml');
  fs.writeFileSync(sitemapPath, xml, 'utf8');
  const distDir = path.join(rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), xml, 'utf8');
  }

  console.log(`[Sitemap] Successfully wrote ${staticRoutes.length + materialUrls.length} URLs to public/sitemap.xml and dist/sitemap.xml`);
}

run().catch(err => {
  console.error('[Sitemap Error]:', err);
  process.exit(1);
});
