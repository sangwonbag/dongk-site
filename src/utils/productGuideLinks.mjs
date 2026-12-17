// Keep the crawler snapshot and customer-facing detail page links identical.
export function productGuideLinks(category) {
  const cat = String(category || '').replace(/\s+/g, '');
  const links = [];
  if (/데코타일|디럭스타일/.test(cat)) links.push(
    ['데코타일 선택 가이드','/guide/decotile-selection'],
    ['데코타일 박스 수량 계산','/guide/decotile-quantity']);
  else if (/장판/.test(cat)) links.push(
    ['장판 두께별 비교','/guide/vinyl-thickness'],
    ['장판과 데코타일 비교','/guide/vinyl-vs-decotile']);
  else if (/벽지|도배/.test(cat)) links.push(['실크·합지 벽지 롤 수 계산','/guide/wallpaper-quantity']);
  else if (/마루/.test(cat)) links.push(['마루 종류 비교','/guide/wood-floor-comparison']);
  else if (/카페트|카펫/.test(cat)) links.push(['사무실 카페트타일 가이드','/guide/office-carpet']);
  return [...links, ['전체 자재 가이드','/guide'], ['실제 시공사례','/cases']];
}
