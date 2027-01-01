import path from 'node:path';
import { quoteProductSeo } from '../../src/data/quoteSearchSeo.mjs';
import { getUniCatalogSpec } from '../../src/utils/uniCatalogSpecs.js';
import { dedupeAdjacentSeoText } from '../../src/utils/seoDisplayName.js';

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


/**
 * The static SEO snapshot is a real no-JS/failure fallback, not the React
 * first paint. Inline styles run before any Vite assets download, including
 * on slow connections. No crawler detection or alternate response.
 */
const BOOT_HEAD = `<style id="dk-boot-styles">
  #dk-boot-shell { display: none; font-family: Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #171717; background: #f7f7f5; box-sizing: border-box; }
  html[data-dk-boot="pending"] #dk-boot-shell { display: grid; min-height: 100vh; min-height: 100dvh; place-items: center; padding: 24px; }
  html[data-dk-boot="pending"] #dk-prerender-content { display: none; }
  html[data-dk-boot="slow"] #dk-boot-shell { display: grid; place-items: center; padding: 32px 20px; }
  #dk-boot-shell .dk-boot-card { max-width: 420px; width: 100%; text-align: center; }
  #dk-boot-shell .dk-boot-brand { font-size: 25px; font-weight: 700; letter-spacing: -.04em; margin: 0 0 16px; }
  #dk-boot-shell .dk-boot-status { font-size: 15px; line-height: 1.6; color: #595959; margin: 0; }
  #dk-boot-shell .dk-boot-progress { width: 104px; height: 3px; background: #dddcd6; margin: 20px auto 0; overflow: hidden; border-radius: 3px; }
  #dk-boot-shell .dk-boot-progress::after { content: ""; display: block; height: 100%; width: 40%; background: #3a2a1e; animation: dk-boot-slide 1.2s ease-in-out infinite alternate; }
  @keyframes dk-boot-slide { from { transform: translateX(0); } to { transform: translateX(150%); } }
  @media (prefers-reduced-motion: reduce) { #dk-boot-shell .dk-boot-progress::after { animation: none; } }
  #dk-boot-shell .dk-boot-recovery { display: none; }
  html[data-dk-boot="slow"] #dk-boot-shell .dk-boot-wait { display: none; }
  html[data-dk-boot="slow"] #dk-boot-shell .dk-boot-recovery { display: block; }
  #dk-boot-retry { display: inline-block; margin-top: 12px; padding: 10px 18px; border: 1px solid #3a2a1e; border-radius: 4px; background: #fff; color: #3a2a1e; font: inherit; cursor: pointer; }
  #dk-prerender-content { box-sizing: border-box; max-width: 1000px; margin: 0 auto; padding: 24px clamp(16px, 4vw, 36px); font: 16px/1.7 Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #171717; overflow-wrap: anywhere; }
  #dk-prerender-content h1 { font-size: clamp(24px, 4vw, 32px); margin: 0 0 16px; }
  #dk-prerender-content h2 { font-size: 20px; margin: 24px 0 12px; }
  #dk-prerender-content p { margin: 8px 0; }
  #dk-prerender-content a { color: #3a2a1e; text-decoration: underline; text-underline-offset: 3px; }
  #dk-prerender-content ul { padding-left: 24px; margin: 16px 0; }
  #dk-prerender-content li { margin: 5px 0; }
  #dk-prerender-content table { border-collapse: collapse; max-width: 100%; }
  #dk-prerender-content td, #dk-prerender-content th { padding: 6px 8px; border: 1px solid #e5e5e5; }
  #dk-prerender-content img { max-width: 100%; height: auto; }
</style>
<script id="dk-boot-script">
(function () {
  document.documentElement.setAttribute('data-dk-boot', 'pending');
  function showRecovery() {
    // React createRoot removes the entire temporary shell on its first commit.
    if (document.getElementById('dk-boot-shell')) {
      document.documentElement.setAttribute('data-dk-boot', 'slow');
    } else {
      document.documentElement.removeAttribute('data-dk-boot');
    }
  }
  window.setTimeout(showRecovery, 10000);
  window.addEventListener('error', function (event) {
    var target = event.target;
    if (target && target.tagName === 'SCRIPT' && target.type === 'module') showRecovery();
  }, true);
  document.addEventListener('click', function (event) {
    if (event.target && event.target.id === 'dk-boot-retry') window.location.reload();
  });
})();
</script>`;

function renderBootRoot(contentHtml) {
  return `<div id="root">
    <div id="dk-boot-shell">
      <div class="dk-boot-card">
        <p class="dk-boot-brand">동경바닥재</p>
        <div class="dk-boot-wait" role="status">
          <p class="dk-boot-status">홈페이지를 불러오는 중입니다.</p>
          <div class="dk-boot-progress" aria-hidden="true"></div>
        </div>
        <div class="dk-boot-recovery">
          <p class="dk-boot-status" role="status">홈페이지 연결이 지연되고 있습니다. 잠시 기다리거나 다시 시도해 주세요.</p>
          <button id="dk-boot-retry" type="button">다시 시도</button>
        </div>
      </div>
    </div>
    <div id="dk-prerender-content">${contentHtml || '<noscript><p>홈페이지 이용을 위해 브라우저에서 JavaScript를 활성화해 주세요.</p></noscript>'}</div>
  </div>`;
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
  html = html.replace(/<\/head>/i, () => `${tags.join('\n    ')}\n    ${BOOT_HEAD}\n  </head>`);
  const root = /<div\b[^>]*\bid\s*=\s*["']root["'][^>]*>\s*<\/div>/i;
  if (!root.test(html)) throw new Error('Expected an empty React root in the Vite base HTML');
  html = html.replace(root, () => renderBootRoot(meta.contentHtml));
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
  const uni = category === '데코타일' ? getUniCatalogSpec(item) : null;
  const displayName = uni ? `KDF 유니데코 ${uni.line} ${uni.shape} ${code}` : dedupeAdjacentSeoText(pieces.join(' '));
  const canonical = `${baseUrl}/materials/${encodeURIComponent(String(item.id))}`;
  const imageUrl = publicImageUrl(item.thumbnail || item.image_url || item.image, baseUrl);
  const size = uni?.size || item.specs?.size || item.size_text || item.spec || '';
  const thickness = item.thickness || item.specs?.thickness || '';
  const packing = uni?.packing || item.specs?.packing || item.packing || '';
  const area = uni?.area || item.specs?.area || '';
  const unit = item.unit || '';
  const rows = [
    ['제조 브랜드', brand], ['카테고리', category], ['라인업', line],
    ['제품코드', code], ['두께', thickness], ['규격', size], ['포장', packing], ['박스당 면적', area], ['판매 단위', unit],
  ].filter(([, value]) => value !== '' && value != null);
  const targeted = quoteProductSeo(item.id);
  const description = uni ? `${displayName} 데코타일 ${uni.thickness}, ${uni.size}, ${uni.packing}, 1박스 ${uni.area}. KDF 2023 카탈로그와 제품 견본을 확인하고 동경바닥재에서 자재 공급·시공 견적을 문의하세요.` : targeted?.description || `${displayName}. ${rows.map(([label, value]) => `${label}: ${value}`).join(', ')}. 동경바닥재에서 제품 규격과 납품·시공 견적을 확인하세요.`;
  // Price and stock are not public. Use a descriptive WebPage rather than an
  // invalid Product rich-result item (which requires Offer/Review/AggregateRating).
  const product = {
    '@context': 'https://schema.org', '@type': 'WebPage', name: displayName,
    url: canonical, description, inLanguage: 'ko-KR', image: [imageUrl],
    about: { '@type': 'Thing', name: displayName, identifier: code || String(item.id), ...(uni ? { description, additionalType: 'https://schema.org/Product' } : {}) },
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
      <img src="${htmlEscape(imageUrl)}" alt="${htmlEscape(uni ? displayName+' 데코타일 ' + uni.size + ' 원본 카탈로그 견본' : displayName)}" loading="lazy" decoding="async" style="max-width:100%;width:480px" />
      <h2>자재 상세 정보</h2>
      <table><tbody>${rows.map(([label, value]) => `<tr><th scope="row">${htmlEscape(label)}</th><td>${htmlEscape(value)}</td></tr>`).join('')}</tbody></table>
      ${item.description ? `<p>${htmlEscape(item.description)}</p>` : ''}
      <p>현장별 납품·시공 조건과 수량에 따른 견적은 문의해 주세요.</p>
      ${uni ? '<p><a href="/samplebooks?bookId=kdf-unideco-2023">KDF 유니데코 2023 샘플북</a> · <a href="/materials?category=%EB%8D%B0%EC%BD%94%ED%83%80%EC%9D%BC&amp;brand=%EC%9C%A0%EB%8B%88">전체 유니데코 제품</a></p><p>카탈로그의 부분 재단 견본이며 실제 색상과 무늬는 실물로 확인하세요. 동일 브랜드 데코타일 50평 이상 무료배송, 박스별 실제 시공면적 및 운임은 견적 시 확인합니다.</p>' : ''}
      <a href="/estimate?materialId=${encodeURIComponent(String(item.id))}">이 자재 견적문의</a>${targeted ? '<p><a href="/guide/commercial-flooring">사무실 데코타일 선택·수량 가이드</a>' + (String(item.id).startsWith('데코타일-kcc-') ? ' · <a href="/guide/kcc-senselay">KCC 센스레이와 센스타일 포장 비교</a>' : '') + '</p>' : ''}
    </article>`;
  return { title: uni ? `${displayName} 데코타일 | 동경바닥재` : targeted?.title || `${displayName} ${category} | 동경바닥재`, description, canonical,
    ogImage: imageUrl, ogType: 'product', jsonLd: [product, breadcrumb], contentHtml };
}
