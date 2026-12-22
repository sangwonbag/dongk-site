import { classifyProductImage } from './productImageResolver.js';
import { galleryPath } from './galleryIdentity.js';

export function addDecoGrid(item, images, index, broken, route) {
  if (item?.category !== '데코타일' || !images.length || images[0] === '/images/no-image.svg') return images;
  if (images.some(src=>classifyProductImage(src)==='2x2')) return images;
  const grid = index['slug:'+route] || index['slug:'+item.slug] || index['slug:'+item.id]
    || [item.image_url,item.image,item.thumbnail,...images]
      .filter(src=>typeof src==='string').map(src=>index[galleryPath(src)]).find(Boolean);
  if (!grid || broken.has(grid)) return images;
  return [images[0], grid, ...images.slice(1)];
}
