import { getUniqueProductImages } from './galleryNormalizer.js';
import { isImportedCatalogProduct } from './importedCatalog.mjs';

import { imageManifest as syncGeneratedManifest } from '../data/materialImageManifest.generated.js';
let syncMappedManifest = null;

let mappedImageManifestCache = syncMappedManifest;
let generatedImageManifestCache = syncGeneratedManifest;
let manifestPromise = null;
const manifestListeners = new Set();

export function isManifestLoaded() {
  return Boolean(mappedImageManifestCache);
}

export function subscribeManifestLoaded(listener) {
  if (typeof listener !== 'function') return () => {};
  manifestListeners.add(listener);
  return () => manifestListeners.delete(listener);
}

export function getMappedImageManifest() {
  return mappedImageManifestCache;
}

let generatedManifestCodeIndex = null;
let generatedManifestNameIndex = null;

export function getGeneratedManifestIndices() {
  if (generatedManifestCodeIndex && generatedManifestNameIndex) {
    return { codeIndex: generatedManifestCodeIndex, nameIndex: generatedManifestNameIndex };
  }
  generatedManifestCodeIndex = new Map();
  generatedManifestNameIndex = new Map();

  const manifest = generatedImageManifestCache;
  if (Array.isArray(manifest)) {
    for (let i = 0; i < manifest.length; i++) {
      const img = manifest[i];
      if (img.extractedCode) {
        const cKey = normalizeCode(img.extractedCode);
        if (cKey) {
          const imgType = img.imageType || classifyProductImage(img.fileName || '');
          const imgPriority = IMAGE_PRIORITY[imgType] !== undefined ? IMAGE_PRIORITY[imgType] : 99;
          const existing = generatedManifestCodeIndex.get(cKey);
          if (!existing) {
            generatedManifestCodeIndex.set(cKey, img);
          } else {
            const existingType = existing.imageType || classifyProductImage(existing.fileName || '');
            const existingPriority = IMAGE_PRIORITY[existingType] !== undefined ? IMAGE_PRIORITY[existingType] : 99;
            if (imgPriority < existingPriority) {
              // Lower number means higher priority (material swatch 0 > 2x2 1 > 90cross 2 > office 3)
              generatedManifestCodeIndex.set(cKey, img);
            }
          }
        }
      }
      if (img.fileName) {
        const lastDot = img.fileName.lastIndexOf('.');
        const namePart = lastDot !== -1 ? img.fileName.slice(0, lastDot) : img.fileName;
        const nKey = normalizeCode(namePart);
        if (nKey) {
          const imgType = img.imageType || classifyProductImage(img.fileName || '');
          const imgPriority = IMAGE_PRIORITY[imgType] !== undefined ? IMAGE_PRIORITY[imgType] : 99;
          const existing = generatedManifestNameIndex.get(nKey);
          if (!existing) {
            generatedManifestNameIndex.set(nKey, img);
          } else {
            const existingType = existing.imageType || classifyProductImage(existing.fileName || '');
            const existingPriority = IMAGE_PRIORITY[existingType] !== undefined ? IMAGE_PRIORITY[existingType] : 99;
            if (imgPriority < existingPriority) {
              generatedManifestNameIndex.set(nKey, img);
            }
          }
        }
      }
    }
  }
  return { codeIndex: generatedManifestCodeIndex, nameIndex: generatedManifestNameIndex };
}

export function prefetchProductImage(url) {
  if (!url || typeof url !== 'string' || url === '/images/no-image.svg') return;
  try {
    const img = new Image();
    img.src = url;
  } catch {
    // ignore
  }
}

/**
 * Lazy loads image manifests only when a product lacks a valid direct DB image URL.
 */
export async function ensureManifestsLoaded() {
  if (mappedImageManifestCache && generatedImageManifestCache) {
    return { mapped: mappedImageManifestCache, generated: generatedImageManifestCache };
  }
  if (!manifestPromise) {
    manifestPromise = Promise.all([
      import('../data/imageManifest.js').then(m => m.imageManifest || {}).catch(() => ({})),
      Promise.resolve(syncGeneratedManifest)
    ]).then(([mapped, generated]) => {
      mappedImageManifestCache = mapped;
      generatedImageManifestCache = generated;
      manifestListeners.forEach((cb) => {
        try { cb(); } catch { /* ignore */ }
      });
      return { mapped, generated };
    });
  }
  return manifestPromise;
}

const DEFAULT_SUPABASE_URL = "https://ymoshkaiwvnmhhcglpjj.supabase.co";
const SUPABASE_ORIGIN = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  DEFAULT_SUPABASE_URL
).replace(/\/+$/, '');
const PUBLIC_STORAGE_BUCKETS = new Set(['materials', 'portfolio-images', 'product-images', 'samplebooks']);
const SUPABASE_PUBLIC_URL_PREFIX = `${SUPABASE_ORIGIN}/storage/v1/object/public/materials/`;

export function getStoragePublicUrl(objectPath, bucket = 'materials') {
  if (!objectPath || typeof objectPath !== 'string') return '/images/no-image.svg';
  const trimmed = objectPath.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (!PUBLIC_STORAGE_BUCKETS.has(bucket)) return '/images/no-image.svg';
  const clean = trimmed.replace(new RegExp(`^/?${bucket}/`), '').replace(/^\/+/, '');
  return `${SUPABASE_ORIGIN}/storage/v1/object/public/${bucket}/${clean}`;
}

/**
 * Safely normalizes any input image URL string.
 * Handles URI decoding, double slashes, Supabase storage URLs, and local relative paths.
 */
export function normalizeProductImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '/images/no-image.svg';

  let str = rawUrl.trim();
  if (!str || str === 'null' || str === 'undefined' || str === '/images/no-image.svg' || str === '/images/deco_tile.png') {
    return '/images/no-image.svg';
  }

  // Already a full HTTP/HTTPS URL
  if (str.startsWith('http://') || str.startsWith('https://')) {
    return str;
  }

  // Local static relative paths under /images/ (e.g. /images/Thumbnail_Image/...)
  if (str.startsWith('/images/')) {
    return str;
  }

  if (str.startsWith('Thumbnail_Image/')) {
    return `/${str}`;
  }

  // Supabase Storage paths
  if (str.startsWith('materials/')) {
    const cleanPath = str.replace(/^materials\//, '');
    return `${SUPABASE_PUBLIC_URL_PREFIX}${cleanPath}`;
  }

  // Local/relative paths starting with /
  if (str.startsWith('/')) {
    return str;
  }

  return `/${str}`;
}

export function cleanProductCode(rawCode) {
  if (!rawCode) return '';
  return String(rawCode)
    .replace(/\s*\(\d+(\.\d+)?T\)/gi, '')
    .replace(/\s*\|\s*/g, ' ')
    .trim();
}

export function normalizeCode(code) {
  if (!code) return '';
  return String(code).replace(/[^a-zA-Z0-9가-힣]/g, '').toUpperCase();
}

export function getKccLineup(product) {
  if (!product) return 'unknown';
  const rawCode = product.code || product.product_code || '';
  const rawName = product.name || product.product_name || '';
  const rawLine = product.line || product.family || product.subLine || '';
  const code = String(rawCode).trim().toUpperCase();
  const name = String(rawName).trim();
  const line = String(rawLine).trim();

  if (code.startsWith('B') || name.startsWith('KCC 센스레이') || line === '센스레이' || line === 'SenseRay') {
    return 'sensray';
  }
  if (name.startsWith('KCC 센스타일 프로') || line === '센스타일 프로' || code.startsWith('GW') || code.startsWith('GS') || /^\d{5}[PMCMG]$/.test(code)) {
    return 'sensestyle-pro';
  }
  if (name.startsWith('KCC 센스타일 트랜디') || line === '센스타일 트랜디' || /^T[SWN]/i.test(code)) {
    return 'sensestyle-trendy';
  }
  if (name.includes('센스레이')) return 'sensray';
  if (name.includes('프로')) return 'sensestyle-pro';
  if (name.includes('트랜디') || name.includes('트렌디')) return 'sensestyle-trendy';

  return 'unknown';
}

/**
 * Returns an ordered list of candidate image URLs for any product object.
 * Candidate priority:
 * 1. Direct DB image fields (image_url, thumbnail_url, main_image_url, etc.)
 * 2. Mapped hash entry in imageManifest.js (Supabase Storage URL)
 * 3. Generated manifest lookup in materialImageManifest.generated.js
 * 4. Sibling code matchers (e.g. 5.0T Sense Lay <-> 3.0T Sense Tile)
 * 5. Default placeholder
 */
export function getProductImageCandidates(product) {
  if (!product) return ['/images/no-image.svg'];
  if (isImportedCatalogProduct(product)) {
    // Numeric ERP codes can collide with another brand after punctuation removal.
    // Only images explicitly attached to this imported product are eligible.
    const direct = [product.image_url, product.thumbnail_url, product.main_image_url,
      product.image, product.thumbnail, ...(Array.isArray(product.images) ? product.images : [])]
      .map(normalizeProductImageUrl).filter(url => url && url !== '/images/no-image.svg');
    return direct.length ? [...new Set(direct)] : ['/images/no-image.svg'];
  }

  const candidates = [];

  const rawCode = product.code || product.product_code || '';
  const rawName = product.name || '';
  const cleanedCode = cleanProductCode(rawCode);
  const cleanedName = cleanProductCode(rawName);

  const codeNorm = normalizeCode(cleanedCode);
  const nameNorm = normalizeCode(cleanedName);

  const lineup = getKccLineup(product);

  const addCandidate = (url) => {
    if (!url || typeof url !== 'string') return;
    const norm = normalizeProductImageUrl(url);
    if (!norm || norm === '/images/no-image.svg' || norm.endsWith('/.webp')) return;
    
    const safeDecoded = (str) => {
      try { return decodeURI(str); } catch { return str; }
    };
    const normDecoded = safeDecoded(norm);
    if (candidates.some(c => safeDecoded(c) === normDecoded)) return;

    // Reject obsolete flat /KCC/KCC_pro/<code>.png paths (all valid KCC_pro files live inside subfolders)
    if (/\/KCC\/KCC_pro\/[^/]+\.(png|jpe?g|webp)$/i.test(normDecoded)) {
      return;
    }

    // Reject obsolete flat /LX/보타닉/ paths (all valid Botanic files live inside subfolders: 450각, 600각, 우드)
    if (/\/LX\/보타닉\/[^/]+\.(png|jpe?g|webp)$/i.test(normDecoded)) {
      return;
    }

    // Strict lineup boundary checks to prevent cross-lineup image bleed
    if (lineup === 'sensray') {
      if (norm.includes('B0122J') && !codeNorm.includes('B0122')) {
        return; // Prevent B0122J from being assigned to other SenseRay products
      }
      const hasOwnCode = codeNorm && normDecoded.toUpperCase().includes(codeNorm);
      if (!hasOwnCode && (norm.includes('/KCC_pro/') || norm.includes('KCC_pro') || norm.includes('센스타일') || norm.includes('TS55') || norm.includes('KCC_square'))) {
        return;
      }
    } else if (lineup === 'sensestyle-pro') {
      if (norm.includes('/센스레이/') || norm.includes('sensray')) {
        return;
      }
    } else if (lineup === 'sensestyle-trendy') {
      if (norm.includes('/센스레이/') || norm.includes('sensray')) {
        return;
      }
    }

    candidates.push(norm);
  };

  // 1. Direct DB fields (Highest Priority for server data accuracy)
  const dbFields = [
    product.image_url,
    product.thumbnail_url,
    product.main_image_url,
    product.image,
    product.imageUrl,
    product.imagePath,
    product.thumbnail,
    product.product_image,
    Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : null,
    Array.isArray(product.galleryImages) && product.galleryImages.length > 0 ? product.galleryImages[0] : null,
    Array.isArray(product.detailImages) && product.detailImages.length > 0 ? product.detailImages[0] : null
  ];

  const deferredLocalMaterialPaths = [];
  for (const field of dbFields) {
    if (!field) continue;
    const str = String(field).trim();
    if (str.startsWith('/images/Thumbnail_Image/materials/')) {
      deferredLocalMaterialPaths.push(str);
    } else {
      addCandidate(str);
    }
  }

  // 2. Fast Indexed Generated manifest lookup (materialImageManifest.generated.js)
  const generatedManifest = generatedImageManifestCache;
  if (generatedManifest && (codeNorm || nameNorm)) {
    const indices = getGeneratedManifestIndices();
    let genMatch = null;

    if (codeNorm) {
      genMatch = indices.codeIndex.get(codeNorm);
    }
    if (!genMatch) {
      // Also match extracted pure product code (e.g. "DBT3082" from "DBT3082 콘크리트 라이트그레이 600")
      const pureMatch = `${rawCode} ${rawName}`.match(/\b(DBT\d{4}|DBW\d{4}|PTT\d{4}|PTW\d{4}|ZOT\s*\d{4}|ZOW\s*\d{4}|EDT\d{4})\b/i);
      if (pureMatch) {
        const pureKey = pureMatch[1].replace(/\s+/g, '').toUpperCase();
        genMatch = indices.codeIndex.get(pureKey);
      }
    }
    if (!genMatch && nameNorm) {
      genMatch = indices.nameIndex.get(nameNorm);
    }

    if (genMatch && genMatch.fullPublicPath) {
      addCandidate(genMatch.fullPublicPath);
    }
  }

  // 3. Mapped Manifest Hash (imageManifest.js - Supabase Storage CDN fallback)
  const mappedManifest = mappedImageManifestCache;
  if (mappedManifest) {
    const lookupKeys = [
      rawCode, cleanedCode, codeNorm,
      rawName, cleanedName, nameNorm,
      product.slug, normalizeCode(product.slug)
    ].filter(Boolean);

    for (const k of lookupKeys) {
      const entry = mappedManifest[k];
      if (entry) {
        const hashes = Array.isArray(entry) ? entry : [entry.thumbnail || entry.images?.[0] || entry.cover];
        for (const hash of hashes) {
          if (hash && typeof hash === 'string') {
            const fullUrl = hash.startsWith('http') ? hash : `${SUPABASE_PUBLIC_URL_PREFIX}${hash.replace(/^materials\//, '')}`;
            addCandidate(fullUrl);
          }
        }
      }
    }
  }

  for (const localPath of deferredLocalMaterialPaths) {
    addCandidate(localPath);
  }

  if (candidates.length === 0) {
    candidates.push('/images/no-image.svg');
  }

  return sortProductImagesByType(candidates, rawCode);
}

/**
 * Unified resolver for obtaining the primary display image URL for any product object.
 */
export function getProductImageUrl(product) {
  const candidates = getProductImageCandidates(product);
  return candidates[0] || '/images/no-image.svg';
}

/**
 * Universal Image Priority for the whole Dongkyung Flooring site:
 * 1. material (자재 원본) -> 0
 * 2. 2x2 (2x2 패턴) -> 1
 * 3. 90cross (90cross 교차 배열) -> 2
 * 4. other (180cross / 보조 각도) -> 3
 * 5. office (사무실 / 상업공간 / 시공 예시) -> 4
 */
export const IMAGE_PRIORITY = {
  material: 0,
  "2x2": 1,
  "90cross": 2,
  other: 3,
  office: 4
};

/**
 * Classifies an image URL strictly into one of the four unified types:
 * - 'material': 자재 원본 대표 스와치 이미지
 * - '2x2': 2행 2열 패턴 연결 이미지
 * - '90cross': 90도 교차 시공 배열 이미지
 * - 'office': 사무실 / 상업공간 / 현장 시공 예시
 * - 'other': 180도 회전 또는 기타 보조 컷
 */
export function classifyProductImage(url, productCode = '') {
  if (!url || typeof url !== 'string') return 'other';
  let decoded = url.split('?')[0];
  try { decoded = decodeURIComponent(decoded); } catch { /* Literal percent in filename */ }
  const fileName = decoded.split('/').pop() || '';
  const lower = fileName.toLowerCase();

  // 1. 2x2 패턴 이미지 (2x2 / 우드 타일 확장 패턴)
  if (
    lower.includes('2x2') ||
    lower.includes('2_2') ||
    lower.includes('2×2') ||
    lower.includes('확장') ||
    lower.includes('expanded') ||
    /^oa\d+_1\.(jpe?g|png|webp|avif)$/i.test(fileName)
  ) {
    return '2x2';
  }

  // 2. 90cross 교차 시공 이미지 (90cross)
  // Strict matching to prevent digits like DLX090 or DBT3090 from false-positive match
  if (
    lower.includes('90cross') ||
    lower.includes('_90cross') ||
    lower.includes('_cross') ||
    lower.includes('크로스') ||
    /(?:^|[_\-\s])90cross(?:[_\-\s.]|$)/i.test(fileName) ||
    /(?:^|[_\-\s])cross(?:[_\-\s.]|$)/i.test(fileName)
  ) {
    return '90cross';
  }

  // 3. 사무실 / 상업공간 / 시공 이미지 (office)
  if (
    lower.includes('사무실') ||
    lower.includes('상업공간') ||
    lower.includes('시공') ||
    /연출|공간컷|인테리어|적용사례|공간예시|카페(?!트|타일)|쇼룸/.test(lower) ||
    /\/(?:catalog_scenes|scenes|installations|construction-cases|시공사례)\//i.test(decoded) ||
    lower.includes('거실') ||
    lower.includes('침실') ||
    lower.includes('주거') ||
    lower.includes('매장') ||
    lower.includes('현장') ||
    lower.includes('office') ||
    lower.includes('commercial') ||
    lower.includes('install') ||
    lower.includes('installation') ||
    lower.includes('interior') ||
    lower.includes('scene') ||
    lower.includes('room') ||
    /^oa\d+_2\.(jpe?g|png|webp|avif)$/i.test(fileName)
  ) {
    return 'office';
  }

  // 4. 180cross / 회전 / 기타 번호 보조 컷 (other)
  if (
    lower.includes('180cross') ||
    lower.includes('회전') ||
    /_([2-9])\.(jpe?g|png|webp|avif)$/i.test(fileName)
  ) {
    return 'other';
  }

  // 5. 기본 자재 원본 (material)
  return 'material';
}

/**
 * Sorts an array of product image URLs strictly by the universal site order:
 * ① 자재 원본 (0) -> ② 2x2 (1) -> ③ 90cross (2) -> ④ 기타 (3) -> ⑤ 시공 예시 (4)
 * Also removes true duplicate files (e.g. Code_1.png when Code.png exists).
 */
export function sortProductImagesByType(images, productCode = '') {
  if (!Array.isArray(images) || images.length === 0) return [];

  const seenPaths = new Set();
  const deduped = [];

  const cleanCode = String(productCode || '').replace(/[^a-zA-Z0-9가-힣]/g, '').toUpperCase();

  for (const src of images) {
    if (!src || typeof src !== 'string') continue;
    const clean = src.split('?')[0].trim();
    if (!clean || clean.includes('no-image.svg') || clean.includes('deco_tile.png') || clean.includes('material-placeholder.jpg') || clean.endsWith('/.webp')) {
      continue;
    }

    const safeDecoded = (() => {
      try { return decodeURI(clean); } catch { return clean; }
    })();
    if (seenPaths.has(safeDecoded)) continue;

    // Remove duplicate original filenames (e.g. Code_1.png when Code.png exists)
    const fileName = decodeURIComponent(clean.split('/').pop() || '');
    if (cleanCode) {
      if (fileName.toUpperCase() === `${cleanCode}_1.PNG` && seenPaths.has(safeDecoded.replace('_1.png', '.png'))) {
        continue;
      }
      if (fileName.toUpperCase() === `${cleanCode}.PNG` && seenPaths.has(safeDecoded.replace('.png', '_1.png'))) {
        const oldIdx = deduped.findIndex(x => {
          try { return decodeURI(x).includes(`${cleanCode}_1.png`); } catch { return false; }
        });
        if (oldIdx !== -1) {
          deduped[oldIdx] = clean;
          seenPaths.add(safeDecoded);
          continue;
        }
      }
    }

    // Deduplicate format variants for same image base name (prefer .webp over .jpg/.png)
    const baseKey = safeDecoded.replace(/\.(webp|jpe?g|png|avif)$/i, '').toLowerCase();
    const isWebp = /\.webp$/i.test(clean);
    const existingIdx = deduped.findIndex(x => {
      try {
        return decodeURI(x).replace(/\.(webp|jpe?g|png|avif)$/i, '').toLowerCase() === baseKey;
      } catch {
        return false;
      }
    });
    if (existingIdx !== -1) {
      if (isWebp && !/\.webp$/i.test(deduped[existingIdx])) {
        deduped[existingIdx] = clean;
        seenPaths.add(safeDecoded);
      }
      continue;
    }
    seenPaths.add(safeDecoded);
    deduped.push(clean);
  }

  return deduped.sort((a, b) => {
    const typeA = classifyProductImage(a, productCode);
    const typeB = classifyProductImage(b, productCode);
    const rankA = IMAGE_PRIORITY[typeA] !== undefined ? IMAGE_PRIORITY[typeA] : 99;
    const rankB = IMAGE_PRIORITY[typeB] !== undefined ? IMAGE_PRIORITY[typeB] : 99;

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    // Sub-sort for 'other' (e.g. 180cross before secondary angles)
    if (typeA === 'other') {
      const aLower = a.toLowerCase();
      const bLower = b.toLowerCase();
      const aSub = aLower.includes('180') ? 1 : 2;
      const bSub = bLower.includes('180') ? 1 : 2;
      if (aSub !== bSub) return aSub - bSub;
    }

    return 0;
  });
}

/**
 * Resolves all available images (main + gallery) for a product object.
 * Strictly sorted by: original (원장) -> pattern2x2 (2x2) -> installation (시공) -> other (기타)
 */
export function getAllProductImages(product) {
  if (!product) return [];
  if (isImportedCatalogProduct(product)) return getProductImageCandidates(product);

  const candidates = getProductImageCandidates(product);

  const arrayFields = [product.images, product.galleryImages, product.detailImages, product.installationImages];
  for (const arr of arrayFields) {
    if (Array.isArray(arr)) {
      arr.forEach(item => {
        if (item) {
          const normalized = normalizeProductImageUrl(item);
          if (normalized !== '/images/no-image.svg' && !candidates.includes(normalized)) {
            candidates.push(normalized);
          }
        }
      });
    }
  }

  // Also collect all matching images from generated manifest for this product code
  const rawCode = product.code || product.product_code || product.productCode || product.name || '';
  const cKey = normalizeCode(rawCode);
  const baseCode = cKey.replace(/[^A-Z0-9]/g, '');

  if (Array.isArray(generatedImageManifestCache) && baseCode) {
    for (let i = 0; i < generatedImageManifestCache.length; i++) {
      const img = generatedImageManifestCache[i];
      if (img.extractedCode && img.fullPublicPath) {
        const imgKey = normalizeCode(img.extractedCode);
        const match = imgKey === cKey || 
          (baseCode.length >= 4 && (
            imgKey === baseCode || 
            (imgKey.startsWith(baseCode) && !/\d/.test(imgKey.slice(baseCode.length))) ||
            (baseCode.startsWith(imgKey) && !/\d/.test(baseCode.slice(imgKey.length)))
          ));
        if (match) {
          const norm = normalizeProductImageUrl(img.fullPublicPath);
          if (norm !== '/images/no-image.svg' && !candidates.includes(norm)) {
            candidates.push(norm);
          }
        }
      }
    }
  }

  // Deduplicate and sort by image type: original -> pattern2x2 -> installation -> other
  return sortProductImagesByType(candidates, rawCode);
}



