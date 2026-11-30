import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SEO_LANDING_CONFIGS } from '../src/data/seoLandingData.js';
import { GUIDE_ARTICLES } from '../src/data/guideData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const BASE_URL = 'https://dkfloor.co.kr';

function htmlEscape(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Brand normalizer helper
function getBrandName(item) {
  let b = (item.brand || item.brandName || '').trim();
  if (!b && item.code) {
    const code = String(item.code).toUpperCase();
    if (code.startsWith('TS')) b = 'KCC';
    else if (code.startsWith('D') || code.startsWith('DS') || code.startsWith('CH')) b = '동신';
    else if (code.includes('LX') || code.startsWith('LX')) b = 'LX';
    else if (code.includes('LG') || code.startsWith('LG')) b = 'LG';
  }
  return b || '동경바닥재';
}

function generateSlug(item) {
  const cat = (item.category || '').trim();
  const brand = getBrandName(item);
  const line = (item.line || item.line_name || '').trim().replace(/\s+/g, '_');
  const code = (item.code || '').trim().replace(/\s+/g, '_');

  const parts = [];
  if (cat) parts.push(cat);
  if (brand) parts.push(brand);
  if (line) parts.push(line);
  if (code) parts.push(code);

  return parts.join('-').toLowerCase();
}

async function runPrerender() {
  console.log('[Prerender] Starting post-build SSG / Static Snapshot Generation...');

  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error('[Prerender Error] dist/index.html does not exist. Run vite build first.');
    process.exit(1);
  }

  const baseHtml = fs.readFileSync(indexPath, 'utf8');

  // Load product dataset
  const materialsFilePath = path.join(rootDir, 'src', 'data', 'generatedMaterials.js');
  let materials = [];

  if (fs.existsSync(materialsFilePath)) {
    try {
      const mod = await import(`file://${materialsFilePath}`);
      materials = mod.generatedMaterials || mod.materials || [];
    } catch (e) {
      console.warn('[Prerender] Failed to load generatedMaterials.js:', e.message);
    }
  }

  if (materials.length === 0) {
    const dbFilePath = path.join(rootDir, 'src', 'data', 'materials.db.js');
    if (fs.existsSync(dbFilePath)) {
      try {
        const mod = await import(`file://${dbFilePath}`);
        materials = mod.materials || [];
      } catch (e) {
        console.warn('[Prerender] Failed to load materials.db.js:', e.message);
      }
    }
  }

  console.log(`[Prerender] Loaded ${materials.length} product materials.`);

  // 1. Static Pages Meta & snapshot generation
  const staticPages = [
    {
      route: '/',
      outPath: path.join(distDir, 'index.html'),
      title: '동경바닥재 | 데코타일·장판·마루·벽지 도매 판매 및 시공',
      description: 'KCC, 동신, LX, 재영 등 다양한 브랜드의 데코타일, 장판, 마루, 벽지를 비교하고 구매할 수 있는 바닥재 전문업체. 자재 납품, 배송 및 전문 시공업체 연계 서비스를 제공합니다.',
      canonical: `${BASE_URL}/`,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'LocalBusiness',
          'name': '동경바닥재 (DK Floor)',
          'alternateName': 'DK Floor',
          'url': BASE_URL,
          'logo': `${BASE_URL}/dk-apple-touch-icon-transparent.png`,
          'image': `${BASE_URL}/dk-apple-touch-icon-transparent.png`,
          'description': '국내 주요 브랜드(KCC, LX, 동신, 재영, 이건 등) 데코타일, 마루, 장판, 벽지 등 프리미엄 바닥재 전문 유통 브랜드',
          'telephone': '02-487-9775',
          'address': { '@type': 'PostalAddress', 'addressRegion': '경기도 하남시', 'addressCountry': 'KR' }
        },
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          'name': '동경바닥재',
          'url': BASE_URL,
          'potentialAction': {
            '@type': 'SearchAction',
            'target': `${BASE_URL}/materials?q={search_term_string}`,
            'query-input': 'required name=search_term_string'
          }
        }
      ]
    },
    {
      route: '/materials',
      outPath: path.join(distDir, 'materials', 'index.html'),
      title: '자재찾기 | 동경바닥재 - 데코타일, 장판, 마루, 벽지, 카페트타일 조회',
      description: '동경바닥재 자재찾기 - KCC, LX, 동신, 재영, 이건 등 국내 주요 바닥재 자재를 상품명, 제품코드, 규격별로 편리하게 검색하고 상세 정보를 확인하세요.',
      canonical: `${BASE_URL}/materials`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': '홈', 'item': `${BASE_URL}/` },
          { '@type': 'ListItem', 'position': 2, 'name': '자재찾기', 'item': `${BASE_URL}/materials` }
        ]
      }
    },
    {
      route: '/samplebooks',
      outPath: path.join(distDir, 'samplebooks', 'index.html'),
      title: '샘플북 조회 | 동경바닥재 - 브랜드별 E-카탈로그 및 Sample Book',
      description: 'KCC, LX, 동신, 재영, 이건, 구정 등 바닥재 대표 제조사의 E-카탈로그 및 샘플북을 고해상도로 편리하게 조회하세요.',
      canonical: `${BASE_URL}/samplebooks`
    },
    {
      route: '/cases',
      outPath: path.join(distDir, 'cases', 'index.html'),
      title: '시공사례 | 동경바닥재 - 데코타일·마루·장판 실제 바닥 시공 포트폴리오',
      description: '동경바닥재의 실제 주거, 사무, 상업 공간 바닥재(데코타일, 마루, 장판, 카페트타일) 시공사례 포트폴리오를 확인하세요.',
      canonical: `${BASE_URL}/cases`
    },
    {
      route: '/estimate',
      outPath: path.join(distDir, 'estimate', 'index.html'),
      title: '바닥재·벽지 자재 견적문의 | 동경바닥재',
      description: '제품명·코드·규격과 현장 정보로 동경바닥재에 자재 납품 및 시공 견적을 문의하세요. 상담 후 개별 견적을 안내합니다.',
      canonical: `${BASE_URL}/estimate`
    },
    {
      route: '/guide',
      outPath: path.join(distDir, 'guide', 'index.html'),
      title: '어떤 바닥재가 맞을까요? | 바닥재 가이드 | 동경바닥재',
      description: '집, 상가, 사무실 등 공간과 예산에 맞는 바닥재(장판, 데코타일, 강마루)를 비교하고 실제 판매 제품과 예상 견적까지 확인해 보세요.',
      canonical: `${BASE_URL}/guide`
    },
    {
      route: '/guide/flooring-types',
      outPath: path.join(distDir, 'guide', 'flooring-types', 'index.html'),
      title: '바닥재 종류 완벽 비교 가이드 | 장판·데코타일·마루 특징 | 동경바닥재',
      description: '장판, 데코타일, 강마루, 강화마루, 원목마루의 소재별 특징, 시공 방식, 열전도율, 내구성 차이를 전문가 기준으로 한눈에 정리했습니다.',
      canonical: `${BASE_URL}/guide/flooring-types`
    },
    {
      route: '/guide/vinyl-vs-decotile',
      outPath: path.join(distDir, 'guide', 'vinyl-vs-decotile', 'index.html'),
      title: '장판 vs 데코타일 차이 완벽 비교표 | 동경바닥재 가이드',
      description: '장판과 데코타일 중 우리 집에 무엇이 맞을까? 내구성, 물 수밀성, 시공비, 보수 용이성 9가지 비교표와 공간별 최적 추천을 확인하세요.',
      canonical: `${BASE_URL}/guide/vinyl-vs-decotile`
    },
    {
      route: '/guide/flooring-price',
      outPath: path.join(distDir, 'guide', 'flooring-price', 'index.html'),
      title: '바닥재 가격 계산 방식 및 평수 견적 산정 가이드 | 동경바닥재',
      description: '바닥재 평당 자재비부터 시공 인건비, 부자재(본드/마감재), 철거비 계산 법을 정리했습니다. 실시간 자동견적 계산기를 바로 이용해보세요.',
      canonical: `${BASE_URL}/guide/flooring-price`
    },
    {
      route: '/guide/apartment-flooring',
      outPath: path.join(distDir, 'guide', 'apartment-flooring', 'index.html'),
      title: '아파트 바닥재 추천 가이드 | 장판 vs 마루 선택 기준 | 동경바닥재',
      description: '아파트 주거 환경에 가장 적합한 2.2T~4.5T 장판과 강마루를 비교하고, 층간소음 완화 및 온돌 난방 효율을 높이는 바닥재를 추천합니다.',
      canonical: `${BASE_URL}/guide/apartment-flooring`
    },
    {
      route: '/guide/commercial-flooring',
      outPath: path.join(distDir, 'guide', 'commercial-flooring', 'index.html'),
      title: '상가·사무실 바닥재 추천 | 데코타일 3.0T 시공 가이드 | 동경바닥재',
      description: '사무실, 카페, 매장, 병원 상가에 필수적인 데코타일 3.0T의 내구성, 스톤/우드 패턴, 낱개 보수 장점과 견적 가이드를 제공합니다.',
      canonical: `${BASE_URL}/guide/commercial-flooring`
    },
    {
      route: '/guide/pet-flooring',
      outPath: path.join(distDir, 'guide', 'pet-flooring', 'index.html'),
      title: '반려동물이 있는 집 바닥재 추천 | 슬개골 방지 장판 | 동경바닥재',
      description: '반려견 발톱 긁힘 방지, 슬개골 탈구 예방 논슬립 엠보, 배변 실수도 손쉽게 닦아내는 친환경 고두께 장판 가이드입니다.',
      canonical: `${BASE_URL}/guide/pet-flooring`
    },
    {
      route: '/guide/vinyl-thickness',
      outPath: path.join(distDir, 'guide', 'vinyl-thickness', 'index.html'),
      title: '장판 두께 선택 가이드 (1.8T~5.0T 차이와 추천) | 동경바닥재',
      description: '장판 두께 1.8T, 2.2T, 3.2T, 4.5T, 5.0T의 용도별 차이와 가격 대비 성능, 쿠션감, 층간 생활소음 완화 정도를 비교해 드립니다.',
      canonical: `${BASE_URL}/guide/vinyl-thickness`
    },
    {
      route: '/guide/decotile-quantity',
      outPath: path.join(distDir, 'guide', 'decotile-quantity', 'index.html'),
      title: '데코타일 수량 계산기 | 평수 대비 필요 박스 수 계산 | 동경바닥재',
      description: '데코타일 1박스 면적(1평=3.31㎡) 기준, 재단 로스율(5~10%)을 고려한 정확한 데코타일 박스 수 수량 계산 공식과 실시간 계산기를 제공합니다.',
      canonical: `${BASE_URL}/guide/decotile-quantity`
    },
    // 신규 17개 카테고리·브랜드·시공 SEO 랜딩페이지 자동 프리렌더
    ...Object.values(SEO_LANDING_CONFIGS).map((cfg) => ({
      route: cfg.path,
      outPath: path.join(distDir, ...cfg.path.replace(/^\//, '').split('/'), 'index.html'),
      title: cfg.title,
      description: cfg.description,
      canonical: `${BASE_URL}${cfg.path}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '홈', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: cfg.h1, item: `${BASE_URL}${cfg.path}` },
        ],
      },
    })),
    // 신규 가이드 페이지 자동 프리렌더
    ...Object.values(GUIDE_ARTICLES)
      .filter((g) => !['flooring-types', 'vinyl-vs-decotile', 'flooring-price', 'apartment-flooring', 'commercial-flooring', 'pet-flooring', 'vinyl-thickness', 'decotile-quantity'].includes(g.slug))
      .map((g) => ({
        route: `/guide/${g.slug}`,
        outPath: path.join(distDir, 'guide', g.slug, 'index.html'),
        title: g.metaTitle || `${g.title} | 동경바닥재`,
        description: g.metaDescription || g.aiSummary || g.subtitle,
        canonical: `${BASE_URL}/guide/${g.slug}`,
      })),
    {
      route: '/privacy-policy',
      outPath: path.join(distDir, 'privacy-policy', 'index.html'),
      title: '개인정보 처리방침 | 동경바닥재',
      description: '동경바닥재 개인정보 처리방침 안내',
      canonical: `${BASE_URL}/privacy-policy`
    },
    {
      route: '/terms-of-service',
      outPath: path.join(distDir, 'terms-of-service', 'index.html'),
      title: '서비스 이용약관 | 동경바닥재',
      description: '동경바닥재 서비스 이용약관 안내',
      canonical: `${BASE_URL}/terms-of-service`
    },
    {
      route: '/refund-policy',
      outPath: path.join(distDir, 'refund-policy', 'index.html'),
      title: '환불·교환·취소정책 | 동경바닥재',
      description: '동경바닥재 주문 취소, 환불 및 교환/반품 규정 안내',
      canonical: `${BASE_URL}/refund-policy`
    },
    {
      route: '/cookie-policy',
      outPath: path.join(distDir, 'cookie-policy', 'index.html'),
      title: '쿠키 및 스토리지 정책 | 동경바닥재',
      description: '동경바닥재 쿠키 및 브라우저 로컬 저장소 이용 정책 안내',
      canonical: `${BASE_URL}/cookie-policy`
    },
    // Private noindex SPA routes & sub-routes
    { route: '/estimate/request', outPath: path.join(distDir, 'estimate', 'request', 'index.html'), title: '자동견적 | 동경바닥재', noindex: true },
    { route: '/quote', outPath: path.join(distDir, 'quote', 'index.html'), title: '자동견적 | 동경바닥재', noindex: true },
    { route: '/company', outPath: path.join(distDir, 'company', 'index.html'), title: '회사소개 | 동경바닥재' },
    { route: '/customer-center', outPath: path.join(distDir, 'customer-center', 'index.html'), title: '고객센터 | 동경바닥재' },
    { route: '/login', outPath: path.join(distDir, 'login', 'index.html'), title: '로그인 | 동경바닥재', noindex: true },
    { route: '/login-callback', outPath: path.join(distDir, 'login-callback', 'index.html'), title: '로그인 처리 중 | 동경바닥재', noindex: true },
    { route: '/auth/callback', outPath: path.join(distDir, 'auth', 'callback', 'index.html'), title: '로그인 처리 중 | 동경바닥재', noindex: true },
    { route: '/reset-password', outPath: path.join(distDir, 'reset-password', 'index.html'), title: '비밀번호 재설정 | 동경바닥재', noindex: true },
    { route: '/account/update-password', outPath: path.join(distDir, 'account', 'update-password', 'index.html'), title: '비밀번호 재설정 | 동경바닥재', noindex: true },
    { route: '/signup', outPath: path.join(distDir, 'signup', 'index.html'), title: '회원가입 | 동경바닥재', noindex: true },
    { route: '/cart', outPath: path.join(distDir, 'cart', 'index.html'), title: '장바구니 | 동경바닥재', noindex: true },
    { route: '/checkout', outPath: path.join(distDir, 'checkout', 'index.html'), title: '주문 결제 | 동경바닥재', noindex: true },
    { route: '/order-complete', outPath: path.join(distDir, 'order-complete', 'index.html'), title: '주문 완료 | 동경바닥재', noindex: true },
    { route: '/orders', outPath: path.join(distDir, 'orders', 'index.html'), title: '주문 내역 | 동경바닥재', noindex: true },
    { route: '/admin-orders', outPath: path.join(distDir, 'admin-orders', 'index.html'), title: '관리자 주문 | 동경바닥재', noindex: true },
    { route: '/mypage', outPath: path.join(distDir, 'mypage', 'index.html'), title: '마이페이지 | 동경바닥재', noindex: true },
    { route: '/mypage/estimates', outPath: path.join(distDir, 'mypage', 'estimates', 'index.html'), title: '견적 내역 | 동경바닥재', noindex: true },
    { route: '/privacy', outPath: path.join(distDir, 'privacy', 'index.html'), title: '개인정보 처리방침 | 동경바닥재' },
    { route: '/admin', outPath: path.join(distDir, 'admin', 'index.html'), title: '관리자 센터 | 동경바닥재', noindex: true },
    { route: '/admin/inquiries', outPath: path.join(distDir, 'admin', 'inquiries', 'index.html'), title: '관리자 문의 | 동경바닥재', noindex: true },
    { route: '/admin/estimates', outPath: path.join(distDir, 'admin', 'estimates', 'index.html'), title: '관리자 견적 | 동경바닥재', noindex: true },
    { route: '/admin/estimate-inquiries', outPath: path.join(distDir, 'admin', 'estimate-inquiries', 'index.html'), title: '관리자 견적상담 | 동경바닥재', noindex: true },
    { route: '/admin/products', outPath: path.join(distDir, 'admin', 'products', 'index.html'), title: '관리자 상품 | 동경바닥재', noindex: true },
    { route: '/admin/materials', outPath: path.join(distDir, 'admin', 'materials', 'index.html'), title: '관리자 자재 | 동경바닥재', noindex: true },
    { route: '/admin/orders', outPath: path.join(distDir, 'admin', 'orders', 'index.html'), title: '관리자 주문관리 | 동경바닥재', noindex: true }
  ];

  function generatePageHtml(meta) {
    let html = baseHtml;

    if (meta.title) {
      html = html.replace(/<title>.*?<\/title>/i, `<title>${htmlEscape(meta.title)}<\/title>`);
    }

    let metaTags = '';
    metaTags += `\n    <meta name="description" content="${htmlEscape(meta.description || '')}" />`;
    metaTags += `\n    <meta name="robots" content="${meta.noindex ? 'noindex, nofollow' : 'index, follow'}" />`;
    if (meta.canonical) {
      metaTags += `\n    <link rel="canonical" href="${htmlEscape(meta.canonical)}" />`;
    }

    metaTags += `\n    <meta property="og:title" content="${htmlEscape(meta.title || '')}" />`;
    metaTags += `\n    <meta property="og:description" content="${htmlEscape(meta.description || '')}" />`;
    metaTags += `\n    <meta property="og:url" content="${htmlEscape(meta.canonical || BASE_URL)}" />`;
    metaTags += `\n    <meta property="og:image" content="${htmlEscape(meta.ogImage || `${BASE_URL}/dk-apple-touch-icon-transparent.png`)}" />`;
    metaTags += `\n    <meta property="og:type" content="${meta.ogType || 'website'}" />`;
    metaTags += `\n    <meta property="og:site_name" content="동경바닥재" />`;

    metaTags += `\n    <meta name="twitter:card" content="summary_large_image" />`;
    metaTags += `\n    <meta name="twitter:title" content="${htmlEscape(meta.title || '')}" />`;
    metaTags += `\n    <meta name="twitter:description" content="${htmlEscape(meta.description || '')}" />`;
    metaTags += `\n    <meta name="twitter:image" content="${htmlEscape(meta.ogImage || `${BASE_URL}/dk-apple-touch-icon-transparent.png`)}" />`;

    if (meta.jsonLd) {
      const jsonStr = JSON.stringify(meta.jsonLd);
      metaTags += `\n    <script type="application/ld+json" data-seo="json-ld">${jsonStr}</script>`;
    }

    html = html.replace(/<meta name="description"[^>]*>/gi, '');
    html = html.replace('</head>', `${metaTags}\n  </head>`);

    if (meta.contentHtml) {
      html = html.replace('<div id="root"></div>', `<div id="root">${meta.contentHtml}</div>`);
    }

    return html;
  }

  // Generate static pages
  for (const page of staticPages) {
    const html = generatePageHtml(page);

    const dirPath = page.outPath;
    const dir = path.dirname(dirPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(dirPath, html, 'utf8');

    console.log(`[Prerender] Wrote static snapshot: ${page.route} -> ${page.outPath}`);
  }

  // 2. Generate Product Detail SSG snapshots for ALL candidate identifiers
  let prodCount = 0;
  const createdPaths = new Set();

  for (const item of materials) {
    const brand = getBrandName(item);
    const category = item.category || '바닥재';
    const line = item.line || '';
    const name = item.name || item.code || '';
    const code = item.code || '';

    // Collect all valid URL key aliases for this product
    const candidateKeys = new Set();

    if (item.id) candidateKeys.add(String(item.id));
    if (item.product_id) candidateKeys.add(String(item.product_id));
    if (item.slug) candidateKeys.add(String(item.slug));
    if (code) {
      candidateKeys.add(code);
      candidateKeys.add(code.replace(/\s+/g, '_'));
      candidateKeys.add(code.replace(/\s+/g, '-'));
    }
    const autoSlug = generateSlug(item);
    if (autoSlug) candidateKeys.add(autoSlug);

    const primaryKey = String(item.id || item.slug || code);

    const displayName = `${brand} ${line} ${name}`.replace(/\s+/g, ' ').trim();
    const pageTitle = `${brand} ${line ? `${line} ` : ''}${name} ${category} | 동경바닥재`.replace(/\s+/g, ' ').trim();

    const size = item.specs?.size || item.spec || item.size_text || '';
    const thickness = item.thickness || item.specs?.thickness || '';
    const packing = item.specs?.packing || item.unit || item.packing || '';
    const unit = item.unit || '박스';
    const adhesive = (category === '데코타일') ? '데코타일 본드' : (item.adhesive || '권장 전용 본드');

    const descParts = [];
    if (brand) descParts.push(`브랜드: ${brand}`);
    if (category) descParts.push(`카테고리: ${category}`);
    if (line) descParts.push(`라인업: ${line}`);
    if (code) descParts.push(`제품코드: ${code}`);
    if (thickness) descParts.push(`두께: ${thickness}`);
    if (size) descParts.push(`규격: ${size}`);
    if (packing) descParts.push(`포장: ${packing}`);
    if (unit) descParts.push(`판매단위: ${unit}`);
    if (adhesive) descParts.push(`권장접착제: ${adhesive}`);

    const pageDesc = `${displayName}. ${descParts.join(', ')}. 동경바닥재에서 제품 규격을 확인하고 납품·시공 견적을 문의하세요.`;
    const canonicalUrl = `${BASE_URL}/materials/${encodeURIComponent(primaryKey)}`;
    const imgUrl = item.thumbnail ? (item.thumbnail.startsWith('http') ? item.thumbnail : `${BASE_URL}${item.thumbnail}`) : `${BASE_URL}/dk-apple-touch-icon-transparent.png`;

    const productJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      'name': displayName,
      'image': [imgUrl],
      'description': pageDesc,
      'sku': code || String(primaryKey),
      'brand': { '@type': 'Brand', 'name': brand },
      'url': canonicalUrl,
      'mainEntityOfPage': canonicalUrl,
      'category': category,
      'additionalProperty': [
        ...(thickness ? [{ '@type': 'PropertyValue', 'name': '두께', 'value': String(thickness) }] : []),
        ...(size ? [{ '@type': 'PropertyValue', 'name': '규격', 'value': String(size) }] : []),
        ...(packing ? [{ '@type': 'PropertyValue', 'name': '포장 단위', 'value': String(packing) }] : []),
        ...(unit ? [{ '@type': 'PropertyValue', 'name': '판매 단위', 'value': String(unit) }] : [])
      ]
    };

    const breadcrumbJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': '홈', 'item': `${BASE_URL}/` },
        { '@type': 'ListItem', 'position': 2, 'name': '자재찾기', 'item': `${BASE_URL}/materials` },
        { '@type': 'ListItem', 'position': 3, 'name': category, 'item': `${BASE_URL}/materials?category=${encodeURIComponent(category)}` },
        { '@type': 'ListItem', 'position': 4, 'name': displayName, 'item': canonicalUrl }
      ]
    };

    const contentHtml = `
      <article style="max-width: 1000px; margin: 0 auto; padding: 20px; font-family: Pretendard, sans-serif;">
        <nav style="font-size: 14px; color: #666; margin-bottom: 20px;">
          <a href="/">홈</a> &gt; <a href="/materials">자재찾기</a> &gt; <a href="/materials?category=${encodeURIComponent(category)}">${htmlEscape(category)}</a> &gt; <span>${htmlEscape(displayName)}</span>
        </nav>
        <h1 style="font-size: 24px; font-weight: 700; color: #111; margin-bottom: 12px;">${htmlEscape(displayName)}</h1>
        <div style="display: flex; gap: 30px; flex-wrap: wrap;">
          <div style="flex: 1; min-width: 280px;">
            <img src="${htmlEscape(imgUrl)}" alt="${htmlEscape(displayName)}" style="width: 100%; border-radius: 8px; border: 1px solid #eee;" />
          </div>
          <div style="flex: 1.2; min-width: 300px;">
            <h2 style="font-size: 18px; margin-bottom: 16px; color: #333;">자재 상세 정보</h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; border-top: 2px solid #333;">
              <tbody>
                <tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left; width: 120px;">제조 브랜드</th><td style="padding: 10px;">${htmlEscape(brand)}</td></tr>
                <tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">카테고리</th><td style="padding: 10px;">${htmlEscape(category)}</td></tr>
                ${line ? `<tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">라인업</th><td style="padding: 10px;">${htmlEscape(line)}</td></tr>` : ''}
                ${code ? `<tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">자재 식별 코드</th><td style="padding: 10px;">${htmlEscape(code)}</td></tr>` : ''}
                ${thickness ? `<tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">두께 규격</th><td style="padding: 10px;">${htmlEscape(thickness)}</td></tr>` : ''}
                ${size ? `<tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">제품 가로세로 규격</th><td style="padding: 10px;">${htmlEscape(size)}</td></tr>` : ''}
                ${packing ? `<tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">포장 패킹 단위</th><td style="padding: 10px;">${htmlEscape(packing)}</td></tr>` : ''}
                <tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">판매 단위</th><td style="padding: 10px;">${htmlEscape(unit)}</td></tr>
                <tr style="border-bottom: 1px solid #eee;"><th style="padding: 10px; background: #f9f9f9; text-align: left;">권장 접착 자재</th><td style="padding: 10px;">${htmlEscape(adhesive)}</td></tr>
              </tbody>
            </table>
            <p style="margin: 20px 0 10px; font-size: 14px; color: #555;">현장별 납품·시공 조건과 수량에 따른 견적은 문의해 주세요.</p>
            <a href="/estimate?materialId=${encodeURIComponent(String(item.id || item.slug || code))}" style="display: inline-block; padding: 12px 20px; background: #b78b37; color: #fff; border-radius: 6px; text-decoration: none; font-weight: 700;">이 자재 견적문의</a>
          </div>
        </div>
      </article>
    `;

    const html = generatePageHtml({
      title: pageTitle,
      description: pageDesc,
      canonical: canonicalUrl,
      ogImage: imgUrl,
      ogType: 'product',
      jsonLd: [productJsonLd, breadcrumbJsonLd],
      contentHtml
    });

    for (const key of candidateKeys) {
      if (!key) continue;
      const outPathDir = path.join(distDir, 'materials', key, 'index.html');

      if (!createdPaths.has(outPathDir)) {
        createdPaths.add(outPathDir);
        const outDir = path.dirname(outPathDir);
        if (!fs.existsSync(outDir)) {
          fs.mkdirSync(outDir, { recursive: true });
        }
        fs.writeFileSync(outPathDir, html, 'utf8');
        prodCount++;
      }
    }
  }

  console.log(`[Prerender] Successfully generated ${prodCount} product static SSG pages across all candidate identifiers in dist/materials/`);
}

runPrerender().catch(err => {
  console.error('[Prerender Error]:', err);
  process.exit(1);
});
