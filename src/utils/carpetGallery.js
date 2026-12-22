import { classifyProductImage } from './productImageResolver.js';
import { galleryPath } from './galleryIdentity.js';

export function addCarpetViews(item, images, index, broken, route) {
  if (!['카페트타일','러버타일'].includes(item?.category) || !images.length || images[0] === '/images/no-image.svg') return images;
  const entry = index['slug:'+route] || index['slug:'+item.slug] || index['slug:'+item.id]
    || [item.image_url,item.image,item.thumbnail,...images].filter(x=>typeof x==='string')
      .map(src=>index[galleryPath(src)]).find(Boolean);
  if (!entry) return images;
  const result = [...images];
  const valid = src => src && !broken.has(src) && !result.includes(src);
  const grid = result.findIndex(src=>classifyProductImage(src)==='2x2');
  if (grid<0 && valid(entry.repeat || entry.grid)) result.splice(1,0,entry.repeat || entry.grid);
  if (valid(entry.cross) && !result.some(src=>classifyProductImage(src)==='90cross')) {
    const pos = result.findIndex(src=>classifyProductImage(src)==='2x2');
    result.splice(pos<0 ? 1 : pos+1,0,entry.cross);
  }
  return result;
}

export function previewLabel(url) {
  if (url?.startsWith('/images/deco-grids/')) return ' · 2×2 배열 예시';
  if (url?.startsWith('/images/rubber-grids/')) {
    return url.endsWith('_90cross.webp') ? ' · 90도 교차 무늬 예시' : ' · 2×2 무늬 예시';
  }
  if (!url?.startsWith('/images/carpet-grids/')) return '';
  if (url.endsWith('_repeat.webp')) return ' · 롤 카페트 무늬 반복 예시';
  if (url.endsWith('_90cross.webp')) return ' · 90도 교차 배열 예시';
  return ' · 2×2 배열 예시';
}
