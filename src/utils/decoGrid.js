import { classifyProductImage } from './productImageResolver.js';
import { galleryPath } from './galleryIdentity.js';
import { getUniCatalogSpec } from './uniCatalogSpecs.js';

export function getUniArrangement(item) {
  const spec = getUniCatalogSpec(item);
  if (!spec || item.category !== '데코타일') return null;
  const code = String(item.code || item.product_code || '').replace(/\s+/g, '').toLowerCase();
  const suffix = spec.shape === '우드' ? 'plank' : spec.shape === '헤링본' ? 'herringbone' : '2x2';
  return `/images/deco-grids/uni/${code}_${suffix}.svg`;
}

export function addDecoGrid(item, images, index, broken, route) {
  if (item?.category !== '데코타일' || !images.length || images[0] === '/images/no-image.svg') return images;
  const uni = getUniArrangement(item);
  if (uni && !broken.has(uni)) return [images[0], uni, ...images.slice(1).filter(src => src !== uni)];
  const grid = index['slug:'+route] || index['slug:'+item.slug] || index['slug:'+item.id]
    || [item.image_url,item.image,item.thumbnail,...images]
      .filter(src=>typeof src==='string').map(src=>index[galleryPath(src)]).find(Boolean);
  if (!grid || broken.has(grid)) return images;
  if (grid.endsWith('_plank.webp')) {
    const rest=images.slice(1).filter(src=>src!==grid && classifyProductImage(src)!=='2x2');
    return [images[0],grid,...rest];
  }
  // One route can serve a DB sheet or an offline single swatch. Only add
  // the generated fallback if the currently visible gallery lacks a sheet.
  if (images.some(src => index['embedded:' + galleryPath(src)] ||
      classifyProductImage(src) === '2x2')) return images;
  return [images[0], grid, ...images.slice(1)];
}

