import fs from 'node:fs';
import path from 'node:path';
import { sampleBooks } from '../src/data/samplebooks.db.js';
import { MARU_CATALOG_REVIEWED_FACTS } from '../src/data/maruCatalogReviewedFacts.js';
import {
  collectMaruCatalogs, maruCatalogName, maruCatalogPath,
  MARU_CATALOG_HUB, MARU_CATALOG_LABEL
} from '../src/utils/maruCatalogSeo.js';

const BASE_URL = 'https://dkfloor.co.kr';
export const catalogs = collectMaruCatalogs(sampleBooks);
const BRAND_ORDER = ['이건', '동화', '구정'];
const guide = '/guide/wood-floor-comparison';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = route => BASE_URL + route;
const anchor = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;
const jsonSafe = value => JSON.stringify(value).replace(/</g, '\\u003c');
const byBrand = (a, b) => {
  const rank = brand => BRAND_ORDER.includes(brand) ? BRAND_ORDER.indexOf(brand) : BRAND_ORDER.length;
  return rank(a.brand) - rank(b.brand) || a.brand.localeCompare(b.brand, 'ko') ||
    maruCatalogName(a).localeCompare(maruCatalogName(b), 'ko');
};
const all = [...catalogs].sort(byBrand);
export const catalogRoutes = [
  { url: MARU_CATALOG_HUB, priority: '0.8', changefreq: 'weekly' },
  ...all.map(book => ({
    url: maruCatalogPath(book), priority: '0.7', changefreq: 'weekly'
  }))
];
export const catalogHubLink = anchor(MARU_CATALOG_HUB, MARU_CATALOG_LABEL);

const style = `
*{box-sizing:border-box}body{margin:0;background:#f8f7f4;color:#26211d;font:16px/1.7 system-ui,-apple-system,sans-serif}
header,footer{background:#fff;border-bottom:1px solid #e3ded6;padding:16px max(5vw,16px)}
header nav, .actions{display:flex;flex-wrap:wrap;gap:16px;align-items:center}main{max-width:1000px;margin:auto;padding:24px 20px 48px}
a{color:#57411f;text-underline-offset:3px}a:focus-visible{outline:3px solid #a97935;outline-offset:3px}
h1{font-size:clamp(1.6rem,4vw,2.4rem);line-height:1.35}h2{font-size:1.2rem;margin-top:28px}
.cover{max-width:260px;width:100%;height:auto;display:block;border:1px solid #e3ded6;border-radius:8px}
.card{padding:24px;border:1px solid #e3ded6;border-radius:12px;background:white}.detail{display:grid;grid-template-columns:minmax(160px,260px) 1fr;gap:24px}
dl{display:grid;grid-template-columns:minmax(88px,auto) 1fr;gap:8px 16px;margin:12px 0}dt{font-weight:700}dd{margin:0;overflow-wrap:anywhere}
.btn{display:inline-block;background:#4c3820;color:#fff;padding:10px 18px;border-radius:7px;font-weight:600}
ul{padding-left:24px}li{margin-bottom:6px}.muted{color:#60584e;font-size:.92rem}
@media(max-width:620px){.detail{grid-template-columns:1fr}.cover{max-width:200px}.card{padding:16px}}
`;
function breadcrumbs(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, url], i) => ({
      '@type': 'ListItem', position: i + 1, name, item: abs(url)
    }))
  };
}
function document({ route, title, description, image, graph, body }) {
  const canonical = abs(route);
  const imageUrl = abs(image || '/dk-apple-touch-icon-transparent.png');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow"><link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(imageUrl)}"><meta property="og:site_name" content="동경바닥재">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(imageUrl)}">
<link rel="icon" href="/dk-favicon-transparent-32x32.png">
<script type="application/ld+json">${jsonSafe({ '@context': 'https://schema.org', '@graph': graph })}</script>
<style>${style}</style></head><body>
<header><nav aria-label="주 메뉴">${anchor('/', '동경바닥재')} ${anchor('/samplebooks', '전체 샘플북')} ${catalogHubLink} ${anchor('/materials', '자재찾기')} ${anchor('/guide', '구매 가이드')}</nav></header>
<main>${body}</main><footer>${anchor('/estimate', '자재·시공 견적문의')} · ${anchor('/privacy-policy', '개인정보 처리방침')}</footer>
</body></html>\n`;
}
export function catalogHubHtml() {
  const groups = [...new Set(all.map(b => b.brand))].map(brand => {
    const items = all.filter(b => b.brand === brand);
    return `<section><h2>${esc(items[0].catalogProvider)} (${items.length}종)</h2><ul>${items.map(b =>
      `<li>${anchor(maruCatalogPath(b), maruCatalogName(b))} — ${esc(b.description)} · PDF ${b.pdfPages}쪽</li>`).join('')}</ul></section>`;
  }).join('');
  const title = '마루 PDF 카탈로그 | 이건·동화·구정 샘플북 | 동경바닥재';
  const description = `이건마루, 동화자연마루, 구정마루의 등록 PDF ${all.length}종을 브랜드와 제품군별로 비교하고 원본 PDF를 열람하세요.`;
  return document({ route: MARU_CATALOG_HUB, title, description,
    graph: [
      { '@type': 'CollectionPage', name: '마루 PDF 카탈로그', url: abs(MARU_CATALOG_HUB), description, inLanguage: 'ko-KR',
        mainEntity: { '@type': 'ItemList', numberOfItems: all.length, itemListElement: all.map((b, i) => ({
          '@type': 'ListItem', position: i+1, name: maruCatalogName(b), url: abs(maruCatalogPath(b))
        })) } },
      breadcrumbs([['홈', '/'], ['샘플북', '/samplebooks'], ['마루 PDF 카탈로그', MARU_CATALOG_HUB]])
    ],
    body: `<nav aria-label="현재 위치">${anchor('/', '홈')} › ${anchor('/samplebooks', '전체 샘플북')} › 마루 PDF 카탈로그</nav>
<h1>마루 PDF 카탈로그</h1><p>${esc(description)}</p><p>제품별 페이지에서 카탈로그 정보와 원본 파일을 확인할 수 있습니다. PDF 등록·검증 상태는 현재 재고나 판매 여부를 보장하지 않습니다.</p>
${groups}<p>${anchor(guide, '강마루·강화마루 선택 가이드')} · ${anchor('/materials?category=마루', '마루 자재찾기')}</p>`
  });
}

function selectionTip(book) {
  const text = book.title + ' ' + book.description;
  if (/종합/.test(text)) return '여러 제품군을 비교할 때 제품군과 색상명을 함께 적고, 개별 카탈로그와 실제 샘플을 대조하세요.';
  if (/강화마루/.test(text)) return '기존 제품 교체라면 판재 폭·두께와 결합부 형태, 하부재 조건을 먼저 확인하세요.';
  if (/원목마루|천연마루|온돌마루/.test(text)) return '수종·표면 마감과 판재 규격을 확인하고, 난방 및 습도 관리 조건은 해당 모델의 제조사 안내를 확인하세요.';
  if (/광폭|초광폭|대형/.test(text)) return '판재 폭과 길이, 문턱·벽 가장자리 재단 폭, 실제 시공 사진의 패턴 연결을 비교하세요.';
  return '색상명과 품번, 판재 폭·길이·두께, 시공 방식 및 포장 단위를 원본과 실제 샘플로 비교하세요.';
}

export function reviewedFacts(book, data = MARU_CATALOG_REVIEWED_FACTS) {
  const rows = data[book.id] ?? [];
  if (!Array.isArray(rows)) throw new Error(`Invalid reviewed facts: ${book.id}`);
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row.label !== 'string' || !row.label.trim() ||
        typeof row.value !== 'string' || !row.value.trim() ||
        !Number.isInteger(row.page) || row.page < 1 || row.page > book.pdfPages) {
      throw new Error(`Invalid reviewed PDF fact: ${book.id}`);
    }
    const key = JSON.stringify([row.label, row.value, row.page]);
    if (seen.has(key)) throw new Error(`Duplicate reviewed PDF fact: ${book.id}`);
    seen.add(key);
  }
  return rows;
}
export function catalogDetailHtml(book) {
  const route = maruCatalogPath(book);
  if (!route) throw new Error('Non-indexable catalog');
  const name = maruCatalogName(book);
  const title = `${name} PDF 카탈로그 | 동경바닥재`;
  const description = `${name} — ${book.description}. 등록된 원본 PDF ${book.pdfPages}쪽, 표지와 구매 전 확인사항을 확인하고 견적을 문의하세요.`;
  // Only a dimension explicitly stated in existing title/description is exposed.
  const thickness = (book.title + ' ' + book.description).match(/(\d+(?:\.\d+)?)\s*mm/i)?.[1];
  const peers = all.filter(b => b.brand === book.brand && b.id !== book.id);
  const dl = [
    ['브랜드', book.catalogProvider], ['제품군·카탈로그', book.title], ['분류', book.category],
    ['등록 설명', book.description], ...(thickness ? [['등록 명칭의 두께', thickness + ' mm']] : []),
    ['원본 PDF 분량', book.pdfPages + '쪽'], ['사이트 등록 검증일', book.verifiedAt]
  ].map(([key,val]) => `<dt>${esc(key)}</dt><dd>${esc(val)}</dd>`).join('');
  const facts = reviewedFacts(book);
  const factsHtml = facts.length ? `<section><h2>원본 PDF에서 확인한 제품 정보</h2><dl>${facts.map(f =>
    `<dt>${esc(f.label)}</dt><dd>${esc(f.value)} (${anchor(book.pdf + '#page=' + f.page, 'PDF ' + f.page + '쪽')})</dd>`).join('')}</dl></section>` : '';
  const graph = [
    { '@type': 'WebPage', name: title, url: abs(route), description, inLanguage: 'ko-KR',
      publisher: { '@type': 'Organization', name: '동경바닥재', url: BASE_URL },
      mainEntity: { '@type': 'CreativeWork', name: name + ' 카탈로그', description: book.description,
        encoding: { '@type': 'MediaObject', contentUrl: abs(book.pdf), encodingFormat: 'application/pdf' },
        image: abs(book.cover) } },
    breadcrumbs([['홈', '/'], ['샘플북', '/samplebooks'], ['마루 PDF 카탈로그', MARU_CATALOG_HUB], [name, route]])
  ];
  return document({ route, title, description, image: book.cover, graph,
    body: `<nav aria-label="현재 위치">${anchor('/', '홈')} › ${anchor('/samplebooks', '샘플북')} › ${catalogHubLink}</nav>
<h1>${esc(name)} PDF 카탈로그</h1>
<div class="card detail"><img class="cover" src="${esc(book.cover)}" alt="${esc(name)} 카탈로그 표지" width="260">
<div><p>${esc(book.description)}. 원본 PDF ${book.pdfPages}쪽을 열람할 수 있습니다.</p><dl>${dl}</dl>
<div class="actions"><a class="btn" href="${esc(book.pdf)}">원본 PDF 보기 (${book.pdfPages}쪽)</a>${anchor('/estimate', '견적문의')}</div></div></div>
${factsHtml}<section><h2>구매 전 확인할 사항</h2><p>${esc(selectionTip(book))}</p>
<p class="muted">위 정보는 사이트에 등록된 카탈로그 명칭·설명 기준입니다. 제조사 발행일, 개별 품번의 상세 규격·재고·단종 여부 및 가격·시공비는 원본과 상담으로 확인하세요.</p>
<p><strong>견적 요청:</strong> ${esc(name)}의 제품명 또는 품번, 필요한 면적(㎡ 또는 평), 배송 지역, 시공 포함 여부를 함께 알려 주세요.</p>
<p>${anchor('/materials?category=마루&brand=' + encodeURIComponent(book.brand), book.brand + ' 마루 자재찾기')} · ${anchor(guide, '마루 선택 가이드')}</p></section>
<section><h2>${esc(book.catalogProvider)}의 다른 카탈로그</h2><ul>${peers.map(b => `<li>${anchor(maruCatalogPath(b), maruCatalogName(b))}</li>`).join('')}</ul><p>${catalogHubLink}</p></section>`
  });
}

export function validateCatalogAssets(distDir) {
  for (const book of all) {
    for (const asset of [book.pdf, book.cover]) {
      const file = path.join(distDir, asset.slice(1));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile() || fs.statSync(file).size < 5) {
        throw new Error(`Missing built catalog asset: ${asset}`);
      }
      const head = Buffer.alloc(5);
      const fd = fs.openSync(file, 'r');
      try { fs.readSync(fd, head, 0, 5, 0); } finally { fs.closeSync(fd); }
      if (asset.endsWith('.pdf') ? head.toString() !== '%PDF-' : !(head[0] === 0xff && head[1] === 0xd8)) {
        throw new Error(`Invalid built catalog asset: ${asset}`);
      }
    }
  }
}
export function writeCatalogPages(distDir) {
  validateCatalogAssets(distDir);
  for (const id of Object.keys(MARU_CATALOG_REVIEWED_FACTS)) {
    if (!all.some(b => b.id === id)) throw new Error(`Reviewed facts for unknown catalog: ${id}`);
  }
  for (const b of all) reviewedFacts(b);
  const folder = path.join(distDir, MARU_CATALOG_HUB.slice(1));
  // This directory is generated exclusively here; remove retired catalog routes.
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  // cleanUrls:true serves these extensionless; the namespace is excluded from the SPA fallback.
  fs.writeFileSync(path.join(distDir, MARU_CATALOG_HUB.slice(1) + '.html'), catalogHubHtml(), 'utf8');
  for (const book of all) fs.writeFileSync(path.join(folder, book.id + '.html'), catalogDetailHtml(book), 'utf8');
  console.log(`[Maru catalog SEO] Wrote hub + ${all.length} catalog pages.`);
}
