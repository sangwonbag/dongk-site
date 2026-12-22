import { classifyProductImage } from './productImageResolver.js';
import { galleryPath } from './galleryIdentity.js';

// Run after deduplication and grid insertion. Match storage aliases even if
// the surviving URL no longer contains the original scene filename.
export function scenesLast(images, details, installations, identities = {}) {
  if (images.length < 2) return images;
  const scenes = new Set();
  const key = src => {
    const path = galleryPath(src);
    return identities[path] ?? path;
  };
  function mark(image, explicit) {
    const src = typeof image === 'string' ? image : image?.url || image?.image_url;
    if (typeof src !== 'string' || !src) return;
    const type = image?.image_type || image?.imageType;
    if (explicit || /^(installation|office|scene|interior|시공사례|시공예시)$/i.test(type) ||
        classifyProductImage(src) === 'office') scenes.add(key(src));
  }
  if (Array.isArray(details)) details.forEach(image => mark(image, false));
  if (Array.isArray(installations)) installations.forEach(image => mark(image, true));
  const product = [], examples = [];
  for (const src of images) {
    if (scenes.has(key(src)) || classifyProductImage(src) === 'office') examples.push(src);
    else product.push(src);
  }
  return product.concat(examples);
}
