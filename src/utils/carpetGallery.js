import { classifyProductImage } from './productImageResolver.js';
import { galleryPath } from './galleryIdentity.js';

export function addCarpetViews(item, images, index, broken, route) {
  if (!['카페트타일','러버타일','마루'].includes(item?.category) || !images.length || images[0] === '/images/no-image.svg') return images;
  const entry = index['slug:'+route] || index['slug:'+item.slug] || index['slug:'+item.id]
    || [item.image_url,item.image,item.thumbnail,...images].filter(x=>typeof x==='string')
      .map(src=>index[galleryPath(src)]).find(Boolean);
  const allowCross = item.category === '카페트타일';
  // NMR44 has verified 현장 사진; keep the swatch/grid and retire its two color simulations.
  const retiredScene = src => item.category === '러버타일' && typeof src === 'string'
    && /\/images\/rubber-scenes\/NMR44_(?:landing|stairs)_scene\.webp$/i.test(galleryPath(src));
  const result = (!allowCross ? images.filter(src => classifyProductImage(src) !== '90cross') : [...images])
    .filter(src => !retiredScene(src));
  if (!entry) return result;
  const valid = src => src && !broken.has(src) && !result.includes(src);
  const grid = result.findIndex(src=>classifyProductImage(src)==='2x2');
  if (grid<0 && valid(entry.repeat || entry.grid)) result.splice(1,0,entry.repeat || entry.grid);
  if (allowCross && valid(entry.cross) && !result.some(src=>classifyProductImage(src)==='90cross')) {
    const pos = result.findIndex(src=>classifyProductImage(src)==='2x2');
    result.splice(pos<0 ? 1 : pos+1,0,entry.cross);
  }
  if (item.category === '러버타일' && Array.isArray(entry.scenes)) {
    for (const scene of entry.scenes) if (!retiredScene(scene) && valid(scene)) result.push(scene);
  }
  return result;
}

export function previewLabel(url) {
  if (url?.startsWith('/images/deco-grids/uni/')) {
    if (url.endsWith('_plank.svg')) return ' · 원본 부분 견본 계단식 확장 예시 (실제 시공사진 아님)';
    if (url.endsWith('_herringbone.svg')) return ' · 헤링본 원장 반복 확대 예시 (실제 시공 배열 아님)';
    return ' · 원본 부분 견본 2×2 배열 예시 (실제 시공사진 아님)';
  }
  if (url?.startsWith('/images/rubber-scenes/')) {
    return url.endsWith('_stairs_scene.webp')
      ? ' · 계단 색상 연출 예시 (실제 시공 사진 아님)'
      : ' · 계단참 색상 연출 예시 (실제 시공 사진 아님)';
  }
  if (url?.startsWith('/images/maru-grids/')) {
    if (url.endsWith('_plank.webp')) return ' · 계단식 확장 예시';
    if (url.endsWith('_square_2x2.webp')) return ' · 정사각 시공 예시 (2×2)';
    if (url.endsWith('_repeat_2x2.webp')) return ' · 2×2 무늬 예시';
    return ' · 일반시공 예시 (엇갈림)';
  }
  if (url?.startsWith('/images/deco-grids/')) {
    return url.endsWith('_plank.webp') ? ' · 계단식 확장 예시' : ' · 2×2 배열 예시';
  }
  if (url?.startsWith('/images/rubber-grids/')) {
    return ' · 2×2 무늬 예시';
  }
  if (!url?.startsWith('/images/carpet-grids/')) return '';
  if (url.endsWith('_repeat.webp')) return ' · 롤 카페트 무늬 반복 예시';
  if (url.endsWith('_90cross.webp')) return ' · 90도 교차 배열 예시';
  return ' · 2×2 배열 예시';
}

