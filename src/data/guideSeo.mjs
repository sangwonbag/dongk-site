// Keep the static build and client navigation on the same canonical URLs and copy.
const ORIGIN = 'https://dkfloor.co.kr';
const publisher = { '@type': 'Organization', name: '동경바닥재', url: ORIGIN + '/' };
export const GUIDE_UPDATED = '2026-12-31';
export const GUIDE_HEADLINE = '바닥재 가이드';
export const GUIDE_INTRO = '사무실에 쓸 데코타일은 박스 수를, 집에 깔 장판은 두께와 주문 길이를 먼저 확인하세요. 실제 시공 사진과 품번을 보고 자재만 또는 시공까지 견적을 요청할 수 있습니다.';
export const GUIDE_SHORTCUTS = [
  ['사무실 데코타일', 'commercial-flooring', '35평 시공 사진과 제품별 수량'],
  ['장판 두께 추천', 'vinyl-thickness', '1.8T부터 5.0T까지 비교'],
  ['장판과 데코타일 차이', 'vinyl-vs-decotile', '같은 타일 무늬, 다른 시공법'],
  ['데코타일 계산기', 'decotile-quantity', '평수와 포장 면적으로 계산'],
  ['KCC 센스레이 5T', 'kcc-senselay', '600각과 직사각 포장 비교'],
  ['바닥재 시공 견적', 'flooring-price', '자재비와 추가 비용 확인']
];
export function guideIndexMeta(articles) {
  const canonical = ORIGIN + '/guide';
  const title = '바닥재 가이드 | 장판 두께·사무실 데코타일·시공 견적 | 동경바닥재';
  return { title, canonical, description: GUIDE_INTRO, jsonLd: {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: GUIDE_HEADLINE, description: GUIDE_INTRO, url: canonical, inLanguage: 'ko-KR', publisher,
    mainEntity: { '@type': 'ItemList', itemListElement: articles.map((g, i) => ({
      '@type': 'ListItem', position: i + 1, name: g.title, url: canonical + '/' + g.slug
    })) }
  } };
}

export function guideMeta(g) {
  const canonical = ORIGIN + '/guide/' + g.slug;
  const images = (g.photos ?? []).map(photo => ORIGIN + photo.src);
  const description = g.metaDescription;
  return {
    title: g.metaTitle, description, canonical, ogType: 'article', ogImage: images[0],
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [{
        '@type': 'Article', '@id': canonical + '#article', url: canonical, mainEntityOfPage: canonical,
        inLanguage: 'ko-KR', headline: g.title, description, author: publisher, publisher,
        ...(g.updated ? { dateModified: g.updated } : {}),
        ...(images.length ? { image: images } : {})
      }, {
        '@type': 'BreadcrumbList',
        itemListElement: g.breadcrumb.map((b, i) => ({
          '@type': 'ListItem', position: i + 1, name: b.label,
          item: b.link ? ORIGIN + b.link : canonical
        }))
      }]
    }
  };
}
