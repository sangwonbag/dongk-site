// api/sitemap.js
// 동경바닥재 동적 분할 Sitemap API (Supabase 상품/시공사례 실시간 반영 + 카탈로그 폴백)
// 비공개 가격, 관리자/회원/장바구니/결제/인증 페이지는 일체 포함하지 않습니다.
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { materials as localMaterials } from '../src/data/materials.db.js';
import { SEO_LANDING_PATHS } from '../src/data/seoLandingData.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

const BASE_URL = 'https://dkfloor.co.kr';

const GUIDE_SLUGS = [
  'flooring-types',
  'vinyl-vs-decotile',
  'flooring-price',
  'apartment-flooring',
  'commercial-flooring',
  'pet-flooring',
  'vinyl-thickness',
  'decotile-quantity',
  'entrance-decotile',
  'diy-flooring',
  'decotile-price',
  'decotile-sizes',
  'kcc-trendy-vs-pro',
  'office-decotile',
  'hospital-flooring',
  'wholesale-guide',
];

function xmlEscape(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getSupabaseClient() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function buildUrlSet(entries) {
  const rows = entries
    .map((e) => {
      const lastmodTag = e.lastmod ? `\n    <lastmod>${xmlEscape(e.lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${xmlEscape(e.loc)}</loc>${lastmodTag}\n    <changefreq>${e.changefreq || 'weekly'}</changefreq>\n    <priority>${e.priority || '0.7'}</priority>\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

export default async function handler(req, res) {
  const type = String(req.query?.type || 'index').toLowerCase();
  const today = new Date().toISOString().split('T')[0];

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400');

  // 1. Sitemap Index (/sitemap.xml)
  if (type === 'index') {
    const sitemaps = [
      `${BASE_URL}/sitemap-pages.xml`,
      `${BASE_URL}/sitemap-products.xml`,
      `${BASE_URL}/sitemap-guides.xml`,
      `${BASE_URL}/sitemap-cases.xml`,
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemaps.map((loc) => `  <sitemap>\n    <loc>${xmlEscape(loc)}</loc>\n    <lastmod>${today}</lastmod>\n  </sitemap>`).join('\n')}
</sitemapindex>
`;
    return res.status(200).send(xml);
  }

  // 2. Static & SEO Landing Pages (/sitemap-pages.xml)
  if (type === 'pages') {
    const corePages = [
      { loc: `${BASE_URL}/`, priority: '1.0', changefreq: 'daily' },
      { loc: `${BASE_URL}/materials`, priority: '0.9', changefreq: 'daily' },
      { loc: `${BASE_URL}/samplebooks`, priority: '0.8', changefreq: 'weekly' },
      { loc: `${BASE_URL}/cases`, priority: '0.9', changefreq: 'weekly' },
      { loc: `${BASE_URL}/guide`, priority: '0.9', changefreq: 'weekly' },
      { loc: `${BASE_URL}/estimate`, priority: '0.8', changefreq: 'monthly' },
    ];
    const landingPages = (SEO_LANDING_PATHS || []).map((p) => ({
      loc: `${BASE_URL}${p}`,
      priority: p.startsWith('/brands/') || p.startsWith('/installation/') ? '0.85' : '0.9',
      changefreq: 'weekly',
    }));
    return res.status(200).send(buildUrlSet([...corePages, ...landingPages]));
  }

  // 3. Guides (/sitemap-guides.xml)
  if (type === 'guides') {
    const entries = GUIDE_SLUGS.map((slug) => ({
      loc: `${BASE_URL}/guide/${slug}`,
      priority: '0.8',
      changefreq: 'monthly',
    }));
    return res.status(200).send(buildUrlSet(entries));
  }

  // 4. Construction Cases (/sitemap-cases.xml)
  if (type === 'cases') {
    const entries = [{ loc: `${BASE_URL}/cases`, priority: '0.9', changefreq: 'weekly', lastmod: today }];
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data } = await sb
          .from('construction_cases')
          .select('id, updated_at, created_at')
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(500);
        if (Array.isArray(data) && data.length > 0) {
          const latest = data[0].updated_at || data[0].created_at;
          if (latest) entries[0].lastmod = new Date(latest).toISOString().split('T')[0];
        }
      } catch {
        // fallback to default entry
      }
    }
    return res.status(200).send(buildUrlSet(entries));
  }

  // 5. Public Products (/sitemap-products.xml) — Supabase 우선, 로컬 DB 폴백
  if (type === 'products') {
    const seen = new Set();
    const entries = [];
    const sb = getSupabaseClient();

    if (sb) {
      try {
        const { data } = await sb
          .from('products')
          .select('id, slug, code, updated_at, active, is_active')
          .limit(5000);
        if (Array.isArray(data)) {
          for (const row of data) {
            if (row.active === false || row.is_active === false) continue;
            const rawId = row.slug || row.id || row.code;
            if (!rawId) continue;
            const key = String(rawId);
            if (seen.has(key)) continue;
            seen.add(key);
            entries.push({
              loc: `${BASE_URL}/materials/${encodeURIComponent(key)}`,
              lastmod: row.updated_at ? new Date(row.updated_at).toISOString().split('T')[0] : undefined,
              priority: '0.7',
              changefreq: 'weekly',
            });
          }
        }
      } catch {
        // fallback to local catalog
      }
    }

    for (const item of localMaterials || []) {
      if (item.active === false || item.is_active === false) continue;
      const rawId = item.id || item.slug || item.code;
      if (!rawId) continue;
      const key = String(rawId);
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({
        loc: `${BASE_URL}/materials/${encodeURIComponent(key)}`,
        lastmod: item.updated_at ? new Date(item.updated_at).toISOString().split('T')[0] : undefined,
        priority: '0.7',
        changefreq: 'weekly',
      });
    }

    return res.status(200).send(buildUrlSet(entries));
  }

  return res.status(404).send('<?xml version="1.0" encoding="UTF-8"?><error>Not Found</error>');
}
