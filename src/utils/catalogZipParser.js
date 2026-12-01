// src/utils/catalogZipParser.js
// 카탈로그 ZIP(manifest.json + products.csv + 이미지 + 샘플북 PDF) 및 PDF 안전 분석 유틸리티
// 브라우저(미리보기)와 서버(검증/승인) 양쪽에서 동일 로직을 재사용합니다.
import JSZip from 'jszip';

const ALLOWED_IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_ASSET_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'json', 'csv', 'txt']);

/**
 * ZIP 경로 조작(Zip Slip) 공격 차단 검증
 */
export function isSafeZipEntryPath(entryPath = '') {
  if (!entryPath || typeof entryPath !== 'string') return false;
  if (entryPath.includes('\0')) return false;
  if (entryPath.startsWith('/') || entryPath.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;

  const normalized = entryPath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg === '..') return false;
  }
  return true;
}

export function normalizeEntryPath(entryPath = '') {
  return String(entryPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
}

export function getExtension(filePath = '') {
  const clean = String(filePath || '').split('?')[0];
  const idx = clean.lastIndexOf('.');
  if (idx === -1) return '';
  return clean.slice(idx + 1).toLowerCase();
}

/**
 * RFC-4180 호환 CSV 파서 (UTF-8 BOM, 따옴표, 쉼표 내 문자열 안전 처리)
 */
export function parseCsvText(csvText = '') {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] !== undefined ? cols[idx] : '';
    });
    return obj;
  });
}

function normalizePriceField(rawPrice, priceStatus) {
  if (String(priceStatus || '').toLowerCase() === 'inquiry') {
    return { price: 0, price_status: 'inquiry' };
  }
  if (rawPrice === null || rawPrice === undefined || rawPrice === '') {
    return { price: 0, price_status: 'inquiry' };
  }
  const num = Number(String(rawPrice).replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) {
    return { price: 0, price_status: 'inquiry' };
  }
  return { price: Math.floor(num), price_status: 'fixed' };
}

function buildCanonicalSlug(category, brand, series, code) {
  const clean = (v) =>
    String(v || '')
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9가-힣_-]/g, '');
  return [clean(category || '데코타일'), clean(brand), clean(series), clean(code)]
    .filter(Boolean)
    .join('-')
    .toLowerCase();
}

/**
 * ZIP 파일(ArrayBuffer / Uint8Array / Buffer / File)을 안전하게 분석하여
 * 브랜드/제품군 자동 분류, 상품 82건 매칭, 이미지/상세설명/주의사항/샘플북 자동 매칭 결과를 반환합니다.
 */
export async function analyzeCatalogZip(input, existingKeys = new Set()) {
  const zip = await JSZip.loadAsync(input);
  const allEntries = Object.values(zip.files).filter((f) => !f.dir);

  const unsafeEntries = [];
  const entryMap = new Map();
  const commonDescriptions = [];
  const commonCautions = [];
  let samplebookPdfEntry = null;
  let samplebookCoverEntry = null;
  let manifestEntry = null;
  let csvEntry = null;

  for (const entry of allEntries) {
    if (!isSafeZipEntryPath(entry.name)) {
      unsafeEntries.push(entry.name);
      continue;
    }

    const normPath = normalizeEntryPath(entry.name);
    const lower = normPath.toLowerCase();
    const ext = getExtension(normPath);

    if (ext && !ALLOWED_ASSET_EXT.has(ext)) {
      continue;
    }

    entryMap.set(normPath, entry);

    if (lower === 'manifest.json' || lower.endsWith('/manifest.json')) {
      if (!manifestEntry) manifestEntry = entry;
    } else if (lower === 'products.csv' || lower.endsWith('/products.csv')) {
      if (!csvEntry) csvEntry = entry;
    } else if (lower.startsWith('description/common/') && ALLOWED_IMAGE_EXT.has(ext)) {
      commonDescriptions.push(normPath);
    } else if (lower.startsWith('cautions/') && ALLOWED_IMAGE_EXT.has(ext)) {
      commonCautions.push(normPath);
    } else if (lower.startsWith('samplebook/') && ext === 'pdf') {
      samplebookPdfEntry = normPath;
    } else if (lower.startsWith('samplebook/') && ALLOWED_IMAGE_EXT.has(ext) && lower.includes('cover')) {
      samplebookCoverEntry = normPath;
    } else if (!samplebookPdfEntry && ext === 'pdf') {
      samplebookPdfEntry = normPath;
    }
  }

  if (unsafeEntries.length > 0) {
    throw new Error(`ZIP 경로 조작(Path Traversal) 위험 파일이 감지되어 차단되었습니다: ${unsafeEntries[0]}`);
  }

  commonDescriptions.sort();
  commonCautions.sort();

  let manifestJson = null;
  if (manifestEntry) {
    const raw = await manifestEntry.async('string');
    manifestJson = JSON.parse(raw);
  }

  let csvRows = [];
  if (csvEntry) {
    const raw = await csvEntry.async('string');
    csvRows = parseCsvText(raw);
  }

  const rawProducts = Array.isArray(manifestJson?.products) && manifestJson.products.length > 0
    ? manifestJson.products
    : csvRows;

  if (!rawProducts || rawProducts.length === 0) {
    throw new Error('ZIP 내부에서 manifest.json 또는 products.csv 상품 데이터를 찾을 수 없습니다.');
  }

  const seenInZip = new Set();
  const parsedProducts = [];
  let newCount = 0;
  let duplicateCount = 0;
  let matchedThumbCount = 0;
  let matchedDetailCount = 0;

  for (const raw of rawProducts) {
    const brand = String(raw.brand || manifestJson?.brand || '미분류').trim();
    const series = String(raw.series || raw.line || manifestJson?.series || '').trim();
    const category = String(raw.category || manifestJson?.category || '데코타일').trim();
    const family = String(raw.family || '').trim();
    const collection = String(raw.collection || '').trim();
    const code = String(raw.product_code || raw.code || '').trim();
    if (!code) continue;

    const dedupeKey = `${brand.toLowerCase()}::${code.replace(/\s+/g, '').toUpperCase()}`;
    if (seenInZip.has(dedupeKey)) continue;
    seenInZip.add(dedupeKey);

    const { price, price_status } = normalizePriceField(raw.sale_price ?? raw.price, raw.price_status);

    const resolveZipAsset = (relPath) => {
      if (!relPath) return null;
      const norm = normalizeEntryPath(relPath);
      return entryMap.has(norm) ? norm : null;
    };

    const thumbnailPath = resolveZipAsset(raw.thumbnail);
    const swatchPath = resolveZipAsset(raw.swatch);
    const scenePath = resolveZipAsset(raw.collection_scene);
    const patternPath = resolveZipAsset(raw.collection_pattern);
    const specImagePath = resolveZipAsset(raw.specification_image);

    if (thumbnailPath) matchedThumbCount += 1;

    const detailPaths = [swatchPath, scenePath, patternPath].filter(Boolean);
    if (detailPaths.length > 0) matchedDetailCount += 1;

    const descriptionPaths = [specImagePath, ...commonDescriptions].filter(Boolean);
    const cautionPaths = [...commonCautions];

    const thicknessStr = raw.thickness_mm ? `${raw.thickness_mm}T` : String(raw.thickness || '3.0T');
    const sizeStr = raw.size_mm ? `${raw.size_mm}mm` : String(raw.size || '');
    const pcsStr = raw.pcs_per_box ? `${raw.pcs_per_box}매` : '';
    const areaStr = raw.area_m2_per_box ? `${raw.area_m2_per_box}㎡` : '';
    const packingStr = [pcsStr, areaStr].filter(Boolean).join(' / ');

    const slug = buildCanonicalSlug(category, brand, series || family, code);
    const isDuplicate =
      existingKeys.has(dedupeKey) ||
      existingKeys.has(code.replace(/\s+/g, '').toUpperCase()) ||
      existingKeys.has(slug);

    if (isDuplicate) duplicateCount += 1;
    else newCount += 1;

    const displayName = [brand, series, collection, code].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

    parsedProducts.push({
      id: slug,
      slug,
      brand,
      category,
      series,
      line: series || family,
      family,
      collection,
      code,
      name: displayName,
      thickness: thicknessStr,
      spec: sizeStr,
      specs: {
        thickness: thicknessStr,
        size: sizeStr,
        packing: packingStr,
        pcs_per_box: pcsStr,
        area: areaStr,
      },
      price,
      price_status,
      source_page: raw.source_page ? Number(raw.source_page) : null,
      review_note: raw.review_note || '',
      thumbnail_entry: thumbnailPath,
      detail_entries: detailPaths,
      description_entries: descriptionPaths,
      caution_entries: cautionPaths,
      is_duplicate: isDuplicate,
      action: isDuplicate ? 'skip_existing' : 'create_new',
    });
  }

  const primary = parsedProducts[0] || {};
  const families = [...new Set(parsedProducts.map((p) => p.family).filter(Boolean))];
  const collections = [...new Set(parsedProducts.map((p) => p.collection).filter(Boolean))];

  return {
    source_name: manifestJson?.source || null,
    manifest_sha256: manifestJson?.sha256 || null,
    category: primary.category || '데코타일',
    brand: primary.brand || '미분류',
    series: primary.series || '',
    families,
    collections,
    total_items: parsedProducts.length,
    new_items_count: newCount,
    duplicate_items_count: duplicateCount,
    matched_thumbnails: matchedThumbCount,
    matched_details: matchedDetailCount,
    common_descriptions: commonDescriptions,
    common_cautions: commonCautions,
    samplebook: {
      included: Boolean(samplebookPdfEntry || samplebookCoverEntry),
      pdf_entry: samplebookPdfEntry,
      cover_entry: samplebookCoverEntry,
      title: `${primary.brand || ''} ${primary.series || ''}`.trim() || '카탈로그 샘플북',
    },
    products: parsedProducts,
  };
}
