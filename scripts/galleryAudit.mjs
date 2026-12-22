import sharp from 'sharp';
import { materials } from '../src/data/materials.db.js';
import { getUniqueProductImages } from '../src/utils/galleryNormalizer.js';
import { ensureManifestsLoaded, getAllProductImages, sortProductImagesByType } from '../src/utils/productImageResolver.js';
import { galleryPath, uniqueGallery } from '../src/utils/galleryIdentity.js';

const side = 32;
async function sample(file, grid) {
  const {data, info} = await sharp(file).rotate().resize(side * grid, side * grid, {fit:'fill'})
    .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const meta = await sharp(file).metadata();
  const tiles = [];
  for (let row = 0; row < grid; row++) {
    for (let col = 0; col < grid; col++) {
      const tile = [];
      for (let y = 0; y < side; y++) {
        const start = ((row * side + y) * info.width + col * side) * 4;
        tile.push(...data.subarray(start, start + side * 4));
      }
      tiles.push(tile);
    }
  }
  return {tiles, aspect: meta.width / meta.height};
}

function samePixels(a, b) {
  let error = 0, energy = 0;
  const means = [0,0,0,0];
  for (let i = 0; i < a.length; i++) means[i % 4] += a[i] / (side * side);
  for (let i = 0; i < a.length; i++) {
    error += (a[i] - b[i]) ** 2;
    energy += (a[i] - means[i % 4]) ** 2;
  }
  return error === 0 || (error < 9 * side * side * 3 && error < energy * 0.12);
}

export function equivalent(a, b) {
  if (Math.abs(a.aspect / b.aspect - 1) > 0.025) return false;
  const n = Math.max(a.tiles.length, b.tiles.length);
  for (let i = 0; i < n; i++) {
    if (!samePixels(a.tiles[i % a.tiles.length], b.tiles[i % b.tiles.length])) return false;
  }
  return true;
}

export async function audit(files) {
  const byHash = new Map(), ids = Object.create(null), sources = new Map();
  for (const { file, local, storage, hash } of files) {
    if (!byHash.has(hash)) byHash.set(hash, byHash.size);
    const id = byHash.get(hash);
    ids[local.normalize('NFC')] = ids[storage] = id;
    sources.set(id, file);
  }
  await ensureManifestsLoaded();
  const groups = materials.map(m => {
    const urls = [...getAllProductImages(m), m.image, m.thumbnail, m.mainImage, m.thumbnailImage,
      ...(Array.isArray(m.images) ? m.images : [])].filter(x => typeof x === 'string');
    return sortProductImagesByType(getUniqueProductImages(urls), m.code);
  });
  const remaining = groups.map(g => uniqueGallery(g, ids));
  const cache = new Map(), parent = new Map();
  let failed = 0;
  function read(id) {
    if (!cache.has(id)) {
      const file = sources.get(id);
      cache.set(id, sample(file, /2x2/i.test(file.split('/').pop()) ? 2 : 1)
        .catch(() => { failed++; return null; }));
    }
    return cache.get(id);
  }
  const find = id => parent.has(id) ? find(parent.get(id)) : id;
  for (const group of remaining) {
    const keys = group.map(url => ids[galleryPath(url)]).filter(id => id !== undefined);
    if (keys.length < 2) continue;
    const samples = await Promise.all(keys.map(read));
    for (let i = 1; i < keys.length; i++) {
      for (let j = 0; j < i; j++) {
        if (samples[i] && samples[j] && equivalent(samples[j], samples[i])) {
          const a = find(keys[j]), b = find(keys[i]);
          if (a !== b) parent.set(b, a);
        }
      }
    }
  }
  for (const path of Object.keys(ids)) ids[path] = find(ids[path]);
  const after = groups.map(g => uniqueGallery(g, ids));
  if (after.some((g,i) => !g.length && groups[i].length)) throw Error('Empty gallery after deduplication');
  const count = lists => lists.reduce((n,g) => n + g.length, 0);
  console.log('Gallery audit', JSON.stringify({products:groups.length, exact:count(groups)-count(remaining),
    visual:count(remaining)-count(after), changed:after.filter((g,i)=>g.length < groups[i].length).length,
    sampled:cache.size, failed, T2201:after[materials.findIndex(m=>m.code==='T2201')]}));
  return ids;
}
