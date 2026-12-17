import path from 'node:path';
import { productGuideLinks } from '../../src/utils/productGuideLinks.mjs';

export function htmlEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

export function serializeJsonLd(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, char => ({
    '<': '\\u003c', '>': '\\u003e', '&': '\\u0026',
    '\u2028': '\\u2028', '\u2029': '\\u2029',
  })[char]);
}

export function publicImageUrl(value, baseUrl) {
  if (!value) return `${baseUrl}/dk-apple-touch-icon-transparent.png`;
  const url = new URL(String(value), `${baseUrl}/`);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Invalid public product image URL');
  }
  return url.href;
}

export function productOutputPath(distDir, key) {
  const value = String(key ?? '');
  if (!value || value !== value.trim() || value === '.' || value === '..' ||
      /[\/\\\u0000-\u001f\u007f]/u.test(value) || /%[0-9a-f]{2}/i.test(value) ||
      Buffer.byteLength(value) > 240) {
    throw new Error(`Unsafe product route key: ${JSON.stringify(value)}`);
  }
  const parent = path.resolve(distDir, 'materials');
  const output = path.resolve(parent, value, 'index.html');
  if (!output.startsWith(`${parent}${path.sep}`)) throw new Error('Product output path escaped dist');
  return output;
}

// Every visitor and crawler receives the same HTML. No user-agent branching.
export function renderPageHtml(baseHtml, meta) {
  let html = baseHtml
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*>/gi, tag =>
      /(?:name|property)\s*=\s*["'](?:description|robots|og:[^"']+|twitter:[^"']+)["']/i.test(tag) ? '' : tag)
    .replace(/<link\b[^>]*>/gi, tag => /rel\s*=\s*["']canonical["']/i.test(tag) ? '' : tag)
    .replace(/<script\b(?=[^>]*type\s*=\s*["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi, '');
  const tags = [
    `<title>${htmlEscape(meta.title || '동경바닥재')}</title>`,
    `<meta name="description" content="${htmlEscape(meta.description || '')}" />`,
    `<meta name="robots" content="${meta.noindex ? 'noindex, nofollow' : 'index, follow'}" />`,
    ...(meta.canonical ? [`<link rel="canonical" href="${htmlEscape(meta.canonical)}" />`] : []),
    ...Object.entries({
      'og:title': meta.title || '', 'og:description': meta.description || '',
      'og:url': meta.canonical || 'https://dkfloor.co.kr',
      'og:image': meta.ogImage || 'https://dkfloor.co.kr/dk-apple-touch-icon-transparent.png',
      'og:type': meta.ogType || 'website', 'og:site_name': '동경바닥재',
    }).map(([key, value]) => `<meta property="${key}" content="${htmlEscape(value)}" />`),
    ...Object.entries({
      'twitter:card': 'summary_large_image', 'twitter:title': meta.title || '',
      'twitter:description': meta.description || '',
      'twitter:image': meta.ogImage || 'https://dkfloor.co.kr/dk-apple-touch-icon-transparent.png',
    }).map(([key, value]) => `<meta name="${key}" content="${htmlEscape(value)}" />`),
    ...(meta.jsonLd ? [`<script type="application/ld+json" data-seo="json-ld">${serializeJsonLd(meta.jsonLd)}</script>`] : []),
  ];
  if (!/<\/head>/i.test(html)) throw new Error('Missing HTML head');
  html = html.replace(/<\/head>/i, () => `${tags.join('\n    ')}\n  </head>`);
  if (meta.contentHtml) {
    const root = /<div\b[^>]*\bid\s*=\s*["']root["'][^>]*>\s*<\/div>/i;
    if (!root.test(html)) throw new Error('Expected an empty React root in the Vite base HTML');
    html = html.replace(root, () => `<div id="root">${meta.contentHtml}</div>`);
  }
  return html;
}

export function createProductMeta(item, baseUrl = 'https://dkfloor.co.kr') {
  if (!item.id) throw new Error('Product canonical id is required');
  const brand = String(item.brand || '');
  const category = String(item.category || '바닥재');
  const line = String(item.line || '');
  const code = String(item.code || '');
  const name = String(item.name || code || item.id);
  const normalize = value => value.replace(/\s+/g, '').toLowerCase();
  const pieces = [];
  if (brand && !normalize(name).includes(normalize(brand))) pieces.push(brand);
  if (line && !normalize(name).includes(normalize(line))) pieces.push(line);
  pieces.push(name);
  if (code && !normalize(name).includes(normalize(code))) pieces.push(code);
  const displayName = pieces.join(' ').replace(/\s+/g, ' ').trim();
  const canonical = `${baseUrl}/materials/${encodeURIComponent(String(item.id))}`;
  const imageUrl = publicImageUrl(item.thumbnail || item.image_url || item.image, baseUrl);
  const size = item.specs?.size || item.size_text || item.spec || '';
  const thickness = item.thickness || item.specs?.thickness || '';
  const packing = item.specs?.packing || item.packing || '';
  const unit = item.unit || '';
  const rows = [
    ['제조 브랜드', brand], ['카테고리', category], ['라인업', line],
    ['제품코드', code], ['두께', thickness], ['규격', size], ['포장', packing], ['판매 단위', unit],
  ].filter(([, value]) => value !== '' && value != null);
  const description = `${displayName}. ${rows.map(([label, value]) => `${label}: ${value}`).join(', ')}. 동경바닥재에서 제품 규격과 납품·시공 견적을 확인하세요.`;
  // Price and stock are not public. Use a descriptive WebPage rather than an
  // invalid Product rich-result item (which requires Offer/Review/AggregateRating).
  const product = {
    '@context': 'https://schema.org', '@type': 'WebPage', name: displayName,
    url: canonical, description, inLanguage: 'ko-KR', image: [imageUrl],
    about: { '@type': 'Thing', name: displayName, identifier: code || String(item.id) },
  };
  const breadcrumb = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '홈', item: `${baseUrl}/` },
      { '@type': 'ListItem', position: 2, name: '자재찾기', item: `${baseUrl}/materials` },
      { '@type': 'ListItem', position: 3, name: displayName, item: canonical },
    ],
  };
  const contentHtml = `
    <article style="max-width:1000px;margin:0 auto;padding:20px;font-family:Pretendard,sans-serif">
      <nav><a href="/">홈</a> &gt; <a href="/materials">자재찾기</a> &gt; <a href="/product-index">전체 제품 목록</a> &gt; ${htmlEscape(displayName)}</nav>
      <h1>${htmlEscape(displayName)}</h1>
      <img src="${htmlEscape(imageUrl)}" alt="${htmlEscape(displayName)}" style="max-width:100%;width:480px" />
      <h2>자재 상세 정보</h2>
      <table><tbody>${rows.map(([label, value]) => `<tr><th scope="row">${htmlEscape(label)}</th><td>${htmlEscape(value)}</td></tr>`).join('')}</tbody></table>
      ${item.description ? `<p>${htmlEscape(item.description)}</p>` : ''}
      <p>현장별 납품·시공 조건과 수량에 따른 견적은 문의해 주세요.</p>
      <a href="/estimate?materialId=${encodeURIComponent(String(item.id))}">이 자재 견적문의</a>
      <section aria-label="관련 자재 가이드와 시공사례"><h2>구매·시공 참고 정보</h2><ul>${productGuideLinks(item.category).map(([label, href]) => `<li><a href="${htmlEscape(href)}">${htmlEscape(label)}</a></li>`).join('')}</ul></section>
    </article>`;
  return { title: `${displayName} ${category} | 동경바닥재`, description, canonical,
    ogImage: imageUrl, ogType: 'product', jsonLd: [product, breadcrumb], contentHtml };
}
