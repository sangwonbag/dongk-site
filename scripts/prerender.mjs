import { catalogHubLink, writeCatalogPages } from './maruCatalogPages.mjs';
import { GUIDE_ARTICLES } from '../src/data/guideData.js';
import { SAMPLEBOOK_SEO_TITLE, SAMPLEBOOK_SEO_DESCRIPTION, KCC_CATALOG_LINKS } from '../src/data/buyingGuides.js';
import { guideMeta, guideIndexMeta, GUIDE_INTRO, GUIDE_HEADLINE, GUIDE_SHORTCUTS } from '../src/data/guideSeo.mjs';
import { comparePacks } from '../src/data/guidePacks.mjs';
import { COMPANY_CONFIG } from '../src/data/companyConfig.js';
import { HOME_JSON_LD, HOME_SEO_TITLE, HOME_SEO_DESCRIPTION } from '../src/data/localBusinessSeo.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { writeProductIndex, productIndexCategory, productPath } from './lib/productIndex.mjs';
import { writeKnowledge } from './lib/knowledgePages.mjs';
import { loadKnowledgeCases } from './lib/knowledgeCases.mjs';
import { loadSeoCatalog, getSeoProductKeys } from './lib/seoCatalog.mjs';
import { htmlEscape, renderPageHtml, createProductMeta, productOutputPath } from './lib/seoHtml.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const BASE_URL = 'https://dkfloor.co.kr';

async function runPrerender() {
  console.log('[Prerender] Starting post-build SSG / Static Snapshot Generation...');

  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error('[Prerender Error] dist/index.html does not exist. Run vite build first.');
    process.exit(1);
  }

  const baseHtml = fs.readFileSync(indexPath, 'utf8');
  // IndexNow verification token is not committed; preview does not publish it.
  if (process.env.VERCEL_ENV === 'production' && process.env.INDEXNOW_KEY) {
    const key=process.env.INDEXNOW_KEY;
    if(!/^[a-zA-Z0-9-]{8,128}$/.test(key))throw Error('Invalid IndexNow key format');
    fs.writeFileSync(path.join(distDir,key+'.txt'),key,'utf8');
  }

  writeCatalogPages(distDir);

  const materials = await loadSeoCatalog(rootDir);

  console.log(`[Prerender] Loaded ${materials.length} product materials.`);
  const productIndexPages = writeProductIndex(distDir, materials);
  const knowledge = writeKnowledge(rootDir, distDir, materials, await loadKnowledgeCases(rootDir));
  const productIndexLinks = '<ul>' + productIndexPages[0].groups.map(g => `<li><a href="${htmlEscape(g.path)}">${htmlEscape(g.label)} 제품·품번 목록 (${g.items.length}개)</a></li>`).join('') + '</ul>';

  // 1. Static Pages Meta & snapshot generation
  const articles = Object.values(GUIDE_ARTICLES);
  const link = ([label, url]) => `<a href="${htmlEscape(url)}">${htmlEscape(label)}</a>`;
  const guideList = '<ul>' + articles.map(g =>
    `<li>${link([g.title, '/guide/' + g.slug])}</li>`
  ).join('') + '</ul>';

  const shortcuts = GUIDE_SHORTCUTS.map(([label, slug]) =>
    link([label, '/guide/' + slug])).join(' · ');
  function renderGuide(g) {
    const byline = '<p>동경바닥재' + (g.updated ?
      ' · <time datetime="' + htmlEscape(g.updated) + '">' + htmlEscape(g.updated) + '</time> 수정' : '') + '</p>';
    const packs = g.packCodes ? '<section><h2>품번별로 몇 박스가 필요할까요?</h2>' +
      '<p>20평 예시 · 재단 여유 5%를 더한 뒤 박스 단위로 올림</p><ul>' +
      comparePacks(g.packCodes).map(row => '<li>' + link([row.label, row.path]) +
        ' · ' + htmlEscape(row.thickness) + ' · ' + htmlEscape(row.size) + ' · ' + row.pieces +
        '장 / ' + row.coverage + '㎡ · ' + row.quantity + '박스</li>').join('') +
      '</ul><p>' + link(['재단 여유율별 박스 수 계산', '/guide/decotile-quantity']) + '</p></section>' : '';
    const photos = (g.photos || []).map(p =>
      `<a href="${htmlEscape(p.href)}" style="display:block;color:inherit"><img src="${htmlEscape(p.src)}" alt="${htmlEscape(p.alt)}" loading="lazy" decoding="async" style="width:100%;height:auto;display:block"><strong>${htmlEscape(p.caption)}</strong> · 사진 ${p.count}장 보기</a>`
    ).join('');
    const gallery = photos ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:20px">${photos}</div><p><a href="/estimate/request">자재·시공 견적 문의</a></p>` : '';
    const sections = (g.sections || []).map(s =>
      `<section><h2>${htmlEscape(s.heading)}</h2><p>${htmlEscape(s.content)}</p>` +
      (s.bullets || []).map(b => `<p>${htmlEscape(b)}</p>`).join('') + '</section>'
    ).join('');
    const questions = (g.faqs || []).map(q =>
      `<details><summary>${htmlEscape(q.question)}</summary><p>${htmlEscape(q.answer)}</p></details>`
    ).join('');
    const links = g.links || [[g.relatedCategory, '/materials?category=' + encodeURIComponent(g.relatedCategory)]];
    const tableNote = g.comparisonTable?.note ? `<p>${htmlEscape(g.comparisonTable.note)}</p>` : '';
    const table = g.comparisonTable ? tableNote + '<table><thead><tr>' + g.comparisonTable.headers.map(h=>`<th scope="col">${htmlEscape(h)}</th>`).join('') + '</tr></thead><tbody>' + g.comparisonTable.rows.map(row=>'<tr>'+row.map(v=>'<td>'+htmlEscape(v)+'</td>').join('')+'</tr>').join('') + '</tbody></table>' : '';
    const codeSet = new Set((g.recommendedCodes || []).map(c=>String(c).replace(/\s+/g,'').toLowerCase()));
    const recommended = materials.filter(item=>item.category===g.relatedCategory && codeSet.has(String(item.code||'').replace(/\s+/g,'').toLowerCase())).slice(0,12);
    const recommendedHtml = recommended.length ? '<h2>관련 제품 상세 정보</h2><ul>'+recommended.map(p=>`<li>${link([[p.brand,p.name,p.code].filter(Boolean).join(' '),productPath(p.id)])}</li>`).join('')+'</ul>' : '';
    const categoryIndex = g.relatedCategory ? productIndexPages.find(p=>p.route===productIndexCategory(g.relatedCategory).path) : null;
    return `<main style="max-width:760px;margin:auto;padding:20px;line-height:1.7">
      <nav><a href="/">홈</a> · <a href="/guide">바닥재 가이드</a></nav>
      <h1>${htmlEscape(g.title)}</h1>${byline}
      ${g.subtitle ? '<p>' + htmlEscape(g.subtitle) + '</p>' : ''}
      <p>${htmlEscape(g.aiSummary)}</p>${packs}${gallery}${table}${sections}
      <nav>${links.map(link).join(' · ')}${g.slug === 'wood-floor-comparison' ? ' · ' + catalogHubLink : ''}</nav>${questions}${recommendedHtml}${categoryIndex?'<p>'+link([g.relatedCategory+' 품번 목록',categoryIndex.route])+'</p>':''}
      <a href="/estimate/request">견적문의</a></main>`;
  }

  const staticPages = [
    {
      route: '/',
      outPath: path.join(distDir, 'index.html'),
      title: HOME_SEO_TITLE,
      description: HOME_SEO_DESCRIPTION,
      canonical: `${BASE_URL}/`,
      contentHtml: '<main><h1>동경바닥재</h1><a href="/materials">자재찾기</a> · <a href="/cases">시공사례</a> · <a href="/guide">바닥재 가이드</a> · <a href="/samplebooks">샘플북</a> · <a href="/estimate/request">무료 견적</a>' + guideList + `<section><h2>동경바닥재 방문 및 상담</h2><p>자재 및 시공 후 A/S 문의는 고객센터에서 상담해 드립니다.</p><p>${htmlEscape(COMPANY_CONFIG.companyName)}</p><p>사업장 주소: ${htmlEscape(COMPANY_CONFIG.address)}</p><p>고객센터: <a href="tel:${htmlEscape(COMPANY_CONFIG.phone)}">${htmlEscape(COMPANY_CONFIG.phone)}</a></p><p>운영시간: ${htmlEscape(COMPANY_CONFIG.operatingHours)}</p></section></main>`,
      jsonLd: HOME_JSON_LD
    },
    {
      route: '/materials',
      outPath: path.join(distDir, 'materials', 'index.html'),
      title: '자재찾기 | 동경바닥재 - 데코타일, 장판, 마루, 벽지, 카페트타일 조회',
      description: '동경바닥재 자재찾기 - KCC, LX, 동신, 재영, 유니데코(KDF), 이건 등 국내 주요 바닥재 자재를 상품명, 제품코드, 규격별로 편리하게 검색하고 상세 정보를 확인하세요.',
      canonical: `${BASE_URL}/materials`,
      contentHtml: `<main><h1>자재찾기</h1><p>브랜드별 상품코드 및 제품 규격을 확인하세요.</p><a href="/product-index">전체 제품 품번 목록</a> · <a href="/knowledge/brands">브랜드별 제품·규격 정보</a> · <a href="/knowledge/brands/b-356eba741f692920">KDF 유니데코 데코타일</a>${productIndexLinks}</main>`,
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
      title: SAMPLEBOOK_SEO_TITLE,
      description: SAMPLEBOOK_SEO_DESCRIPTION,
      canonical: `${BASE_URL}/samplebooks`,
      contentHtml: `<main><h1>바닥재 샘플북·카탈로그</h1><p>${htmlEscape(SAMPLEBOOK_SEO_DESCRIPTION)}</p><p>${link(["KCC 장판·센스타일·센스레이 샘플북 안내", "/guide/kcc-flooring-catalogs"])}</p><ul>${KCC_CATALOG_LINKS.map(item => `<li>${link(item)}</li>`).join("")}</ul><p>${link(["KDF 유니데코 2023 샘플북","/samplebooks?bookId=kdf-unideco-2023"])} · ${link(["유니데코 제품별 품번과 규격","/knowledge/brands/b-356eba741f692920"])}</p><p>${link(["장판 두께별 비교", "/guide/vinyl-thickness"])} · ${link(["자재찾기", "/materials"])}</p></main>`
    },
    {
      route: '/cases',
      outPath: path.join(distDir, 'cases', 'index.html'),
      title: '시공사례 | 동경바닥재 - 데코타일·마루·장판 실제 바닥 시공 포트폴리오',
      description: '동경바닥재의 실제 주거, 사무, 상업 공간 바닥재(데코타일, 마루, 장판, 카페트타일) 시공사례 포트폴리오를 확인하세요.',
      canonical: `${BASE_URL}/cases`,
      contentHtml: `<main><h1>시공사례</h1><a href="/knowledge/cases">공개 시공사례별 사용 자재와 실제 사진</a></main>`
    },
    {
      route: '/estimate',
      outPath: path.join(distDir, 'estimate', 'index.html'),
      title: '바닥재·벽지 자재 무료 견적문의 | 동경바닥재',
      description: '제품명·코드·규격과 현장 정보로 동경바닥재에 자재 납품 및 시공 견적을 문의하세요. 상담 후 무료 맞춤 견적을 안내합니다.',
      canonical: `${BASE_URL}/estimate`,
      contentHtml: `<main><h1>바닥재·벽지 자재 무료 견적문의</h1><p>제품명·품번, 수량이나 시공 면적, 현장 지역을 알려주시면 자재 공급·시공 조건에 맞춰 상담합니다. 수량과 배송·시공 조건 확인 후 견적을 안내합니다.</p><a href="/estimate/request">무료 견적 신청하기</a> · <a href="/materials">상품·품번 찾기</a> · <a href="/cases">실제 시공사례</a></main>`
    },
    {
      route: '/guide',
      outPath: path.join(distDir, 'guide', 'index.html'),
      ...guideIndexMeta(articles),
      contentHtml: `<main><h1>${htmlEscape(GUIDE_HEADLINE)}</h1><p>${htmlEscape(GUIDE_INTRO)}</p>
        <nav>${shortcuts}</nav><p><a href="/estimate/request">무료 견적 문의</a></p><p>${catalogHubLink}</p>
        <p><a href="/knowledge">바닥재·벽지 전문 정보센터</a> · <a href="/knowledge/calculators">자재 수량 계산기</a></p>${guideList}</main>`
    },
    ...articles.map(article => ({
      route: `/guide/${article.slug}`,
      outPath: path.join(distDir, 'guide', article.slug, 'index.html'),
      ...guideMeta(article),
      contentHtml: renderGuide(article)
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
    { route: '/route-unavailable', outPath: path.join(distDir, 'route-unavailable', 'index.html'), title: '요청하신 페이지 확인 | 동경바닥재', noindex: true, contentHtml: '<main><h1>요청하신 페이지 확인</h1><p>상품 또는 페이지를 찾을 수 없거나 정보 확인 중입니다.</p><a href="/materials">자재찾기</a></main>' },
    { route: '/admin', outPath: path.join(distDir, 'admin', 'index.html'), title: '관리자 센터 | 동경바닥재', noindex: true },
    { route: '/admin/inquiries', outPath: path.join(distDir, 'admin', 'inquiries', 'index.html'), title: '관리자 문의 | 동경바닥재', noindex: true },
    { route: '/admin/estimates', outPath: path.join(distDir, 'admin', 'estimates', 'index.html'), title: '관리자 견적 | 동경바닥재', noindex: true },
    { route: '/admin/estimate-inquiries', outPath: path.join(distDir, 'admin', 'estimate-inquiries', 'index.html'), title: '관리자 견적상담 | 동경바닥재', noindex: true },
    { route: '/admin/products', outPath: path.join(distDir, 'admin', 'products', 'index.html'), title: '관리자 상품 | 동경바닥재', noindex: true },
    { route: '/admin/materials', outPath: path.join(distDir, 'admin', 'materials', 'index.html'), title: '관리자 자재 | 동경바닥재', noindex: true },
    { route: '/admin/orders', outPath: path.join(distDir, 'admin', 'orders', 'index.html'), title: '관리자 주문관리 | 동경바닥재', noindex: true }
  ];

  const generatePageHtml = (meta) => renderPageHtml(baseHtml, meta);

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

  // Validate all product routes BEFORE any product output changes.
  const outputs = new Map();
  for (const item of materials) {
    const meta = createProductMeta(item, BASE_URL);
    const brandPage = knowledge.groupRoute.get(String(item.brand || '').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase());
    const relatedCases = knowledge.linkedCases.get(item.id) || [];
    const brandLink = brandPage ? '<p><a href="' + htmlEscape(brandPage) + '">' + htmlEscape(item.brand) + ' 제품·규격 정보</a></p>' : '';
    const caseLinks = relatedCases.length ? '<h2>이 제품의 공개 시공사례</h2><ul>' + relatedCases.map(c=>'<li><a href="'+htmlEscape(c.route)+'">'+htmlEscape(c.title)+'</a></li>').join('') + '</ul>' : '';
    meta.contentHtml = meta.contentHtml.replace('</article>', brandLink + caseLinks + '</article>');
    const html = generatePageHtml(meta);
    for (const key of getSeoProductKeys(item)) {
      const output = productOutputPath(distDir, key);
      const existing = outputs.get(output);
      if (existing && existing.id !== item.id) {
        throw new Error(`Product route collision: ${key}`);
      }
      outputs.set(output, { id: item.id, html });
    }
  }

  // Vite normally clears dist. Also remove stale product snapshots on a direct
  // postbuild rerun so an inactive/removed product cannot leave an old HTML file.
  const materialsDir = path.join(distDir, 'materials');
  if (fs.existsSync(materialsDir)) {
    for (const entry of fs.readdirSync(materialsDir, { withFileTypes: true })) {
      if (entry.isDirectory()) fs.rmSync(path.join(materialsDir, entry.name), { recursive: true });
    }
  }
  for (const [output, { html }] of outputs) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, html, 'utf8');
  }
  console.log(`[Prerender] Generated ${materials.length} canonical products, ${outputs.size} canonical/alias HTML files.`);

}

runPrerender().catch(err => {
  console.error('[Prerender Error]:', err);
  process.exit(1);
});

