import woodFallback from '../generated/woodFallback.json';
import maruFallback from '../generated/maruFallback.json';
import { parseSearchQuery, scoreProduct, getSearchBrandAliases, matchesSearchBrand, matchesSearchThickness } from './materialSearchEngine.js';
import { supabase } from '../lib/supabaseClient.js';
import { dongshinPolymer2026 } from '../data/dongshinPolymer2026.js';
import { normalizeProductDetails, isSentenceDescription, getKccLineup, getMaterialTypeAndLine } from './brandUtils.js';
import { HIDE_SUB_MATERIALS, isSubMaterialCategory } from '../config/categoryConfig.js';
import { isProductSoldOut, cleanProductDescription } from './soldOutUtils.js';
import { compareProductRecommendationPriority } from '../constants/brandPriority.js';
import { getLxCatalogProduct } from './lxProductUtils.js';
import { isImportedCatalogProduct, mapImportedProductRow } from './importedCatalog.mjs';

let localMaterialsCache = null;
let localMaterialsMap = null;

// Pre-build O(1) lookup map for Dongshin Polymer 2026
const dongshinMap = new Map();
if (Array.isArray(dongshinPolymer2026)) {
  for (const d of dongshinPolymer2026) {
    if (d && d.code) {
      dongshinMap.set(d.code.replace(/\s+/g, '').toUpperCase(), d);
    }
  }
}

export async function getLocalMaterials() {
  if (localMaterialsCache) return localMaterialsCache;
  try {
    const mod = await import('../data/materials.db.js');
    const baseMaterials = mod.materials || [];
    let extraCatalogMaterials = [];
    try {
      const fineoMod = await import('../data/fineoUniqueMaterials.generated.js');
      extraCatalogMaterials = fineoMod.fineoUniqueMaterials || [];
    } catch {
      // optional generated catalog
    }
    const baseKeys = new Set(
      baseMaterials.flatMap((m) => [
        String(m.id || '').toUpperCase(),
        String(m.code || '').toUpperCase(),
        String(m.slug || '').toUpperCase(),
      ]).filter(Boolean)
    );
    localMaterialsCache = [
      ...baseMaterials,
      ...extraCatalogMaterials.filter((m) => {
        const idKey = String(m.id || '').toUpperCase();
        const codeKey = String(m.code || '').toUpperCase();
        return !baseKeys.has(idKey) && !baseKeys.has(codeKey);
      }),
    ];
    localMaterialsMap = new Map();
    for (const m of localMaterialsCache) {
      const k = getMaterialMatchKey(m);
      if (k && !localMaterialsMap.has(k)) {
        localMaterialsMap.set(k, m);
      }
    }
  } catch (e) {
    console.error("Failed to dynamically import local materials db:", e);
    localMaterialsCache = [];
    localMaterialsMap = new Map();
  }
  return localMaterialsCache;
}

const normalizeText = (value = "") =>
  String(value).replace(/\s+/g, "").toLowerCase().trim();

const getMaterialMatchKey = (item) => {
  if (!item) return "";
  const brand = normalizeText(item.brand).replace(/글라스$/g, '').replace(/하우시스$/g, '');
  const category = normalizeText(item.category);
  const line = normalizeText(item.line);
  const name = normalizeText(item.name || item.productName);

  // 제품코드가 있는 브랜드는 code 기준
  if (item.code) {
    return `${brand}_${category}_${normalizeText(item.code)}`;
  }

  // 이건마루처럼 code가 없는 제품은 line + name 기준
  return `${brand}_${category}_${line}_${name}`;
};

let cachedProducts = null;
let cachedHomeProducts = null;
const filteredProductsCache = new Map();

// Product Detail In-Memory Cache (TTL: 10 minutes) & In-flight request deduplication
export const productDetailMemoryCache = new Map();
const productDetailInflightRequests = new Map();
const PRODUCT_CACHE_TTL_MS = 10 * 60 * 1000;

export function setCachedProduct(item) {
  if (!item) return;
  const entry = { data: item, timestamp: Date.now() };
  if (item.id != null) {
    productDetailMemoryCache.set(String(item.id).trim().toLowerCase(), entry);
  }
  if (item.product_id != null) {
    productDetailMemoryCache.set(String(item.product_id).trim().toLowerCase(), entry);
  }
  if (item.slug) {
    productDetailMemoryCache.set(String(item.slug).trim().toLowerCase(), entry);
  }
  if (item.code) {
    productDetailMemoryCache.set(String(item.code).trim().toLowerCase(), entry);
    const norm = String(item.code).replace(/[^a-zA-Z0-9가-힣]/g, '').toLowerCase();
    if (norm) productDetailMemoryCache.set(norm, entry);
  }
}

export function getCachedProduct(key) {
  if (!key) return null;
  const cleanKey = String(key).trim().toLowerCase();
  const entry = productDetailMemoryCache.get(cleanKey);
  if (entry) {
    return entry.data;
  }
  const norm = cleanKey.replace(/[^a-zA-Z0-9가-힣]/g, '');
  if (norm) {
    const normEntry = productDetailMemoryCache.get(norm);
    if (normEntry) return normEntry.data;
  }
  return null;
}

export function prefetchProductDetail(routeParam) {
  if (!routeParam) return;
  const cleanKey = String(routeParam).trim().toLowerCase();
  if (productDetailMemoryCache.has(cleanKey)) return;
  fetchProductDetailBySlugOrId(routeParam).catch(() => {});
}

/**
 * Fast home page product fetcher (returns top 20 active products for initial render)
 * Soft-races Supabase against local materials DB to guarantee sub-second rendering without timeouts
 */
export async function fetchHomeProducts(limit = 20) {
  if (cachedHomeProducts && cachedHomeProducts.length >= Math.min(limit, 8)) {
    return cachedHomeProducts;
  }

  if (supabase) {
    try {
      const queryPromise = supabase
        .from('products')
        .select(`
          id, slug, name, product_code, price, thickness, unit, image_url, description, is_featured, is_active, sort_order,
          categories ( id, name ),
          brands ( id, name )
        `)
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .limit(limit);

      // Soft race: Wait up to 2 seconds for live Supabase DB response
      const softTimer = new Promise(resolve => setTimeout(() => resolve({ timeout: true }), 2000));
      const res = await Promise.race([queryPromise, softTimer]);

      if (res && !res.timeout && !res.error && res.data && res.data.length > 0) {
        let mapped = deduplicateProducts(res.data.map(mapProductRow));
        if (HIDE_SUB_MATERIALS) {
          mapped = mapped.filter(m => !isSubMaterialCategory(m));
        }
        cachedHomeProducts = mapped.slice(0, limit);
        return cachedHomeProducts;
      }

      if (res && res.timeout) {
        console.warn("[fetchHomeProducts] Supabase API response > 2s. Seamlessly serving local fallback data for instant render.");
      }
    } catch (e) {
      console.warn("[fetchHomeProducts] Supabase fetch exception (serving local fallback data):", e);
    }
  }

  // Instant local fallback - guaranteed never to throw an exception
  const all = await fetchAllProducts();
  let filteredAll = all;
  if (HIDE_SUB_MATERIALS) {
    filteredAll = all.filter(m => !isSubMaterialCategory(m));
  }
  cachedHomeProducts = filteredAll.slice(0, limit);
  return cachedHomeProducts;
}

export async function fetchAllProducts(forceRefresh = false) {
  if (cachedProducts && !forceRefresh) {
    return cachedProducts;
  }

  let data = null;
  let fetchError = null;

  if (supabase) {
    console.log("Fetching all products from Supabase DB with pagination...");
    try {
      let allProducts = [];
      let page = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data: chunk, error } = await supabase
          .from('products')
          .select(`
            *,
            categories ( id, name ),
            brands ( id, name )
          `)
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (error) {
          fetchError = error;
          break;
        }

        if (!chunk || chunk.length === 0) {
          hasMore = false;
        } else {
          allProducts = allProducts.concat(chunk);
          if (chunk.length < pageSize) {
            hasMore = false;
          } else {
            page++;
          }
        }
      }

      if (!fetchError) {
        data = allProducts;
      }
    } catch (e) {
      console.error("Supabase fetch failed with exception:", e);
      fetchError = e;
    }
  } else {
    console.warn("Supabase client is not initialized. Using local fallback data.");
  }

  if (fetchError || !data || data.length === 0) {
    console.warn("Supabase load failed or returned no data. Falling back to local materials database...", fetchError);
    
    const rawLocalMaterials = await getLocalMaterials();
    // Map local materials to the frontend product structure
    cachedProducts = deduplicateProducts((rawLocalMaterials || []).map(m => {
      const rawLine = m.line || "";
      const validLine = (rawLine && !isSentenceDescription(rawLine)) ? rawLine : "";
      const mapped = {
        id: m.id || m.code,
        code: m.code || "",
        name: m.name || "",
        brand: m.brand || "",
        category: m.category || "",
        price: m.price || 0,
        thickness: m.thickness || "",
        specs: m.specs || {
          thickness: m.thickness || "",
          size: "",
          packing: ""
        },
        thumbnail: m.thumbnail || null,
        images: m.images || [],
        line: validLine,
        type: m.type || "",
        active: m.active ?? true
      };

      if (m.collection) mapped.collection = m.collection;
      if (m.series) mapped.series = m.series;
      if (m.subCategory) mapped.subCategory = m.subCategory;
      if (m.catalog) mapped.catalog = m.catalog;
      if (m.productName) mapped.productName = m.productName;
      if (m.shape) mapped.shape = m.shape;
      if (m.pattern) mapped.pattern = m.pattern;
    for (const field of ["color", "colour", "color_name", "pattern_type"]) {
      if (typeof m[field] === "string") mapped[field] = m[field];
    }
      if (m.specs && m.specs.area) {
        if (!mapped.specs) mapped.specs = {};
        mapped.specs.area = m.specs.area;
      }

      if (mapped.category === '마루') {
        const typeLine = getMaterialTypeAndLine(m);
        mapped.materialType = typeLine.materialType || '강마루';
        mapped.displayLine = typeLine.displayLine || mapped.line;
      }

      return normalizeProductDetails(mapped);
    }));

    console.log("Successfully loaded local fallback materials:", cachedProducts.length);
    return cachedProducts;
  }

  console.log("Supabase response raw rows count:", data.length);

  // Map database columns to the frontend object structure safely
  cachedProducts = deduplicateProducts(data.map(mapProductRow));

  console.log("Successfully loaded and mapped products from Supabase (deduplicated):", cachedProducts.length);
  return cachedProducts;
}

export function mapProductRow(p) {
  if (isImportedCatalogProduct(p)) {
    const mapped = mapImportedProductRow(p);
    const soldOut = isProductSoldOut(p);
    return { ...mapped, is_sold_out: soldOut, isSoldOut: soldOut, description: cleanProductDescription(mapped.description) };
  }
  const code = p.product_code || "";
  const rawBrand = p.brands?.name || "";
  const brandName = (rawBrand === '이건' || rawBrand === '이건마루') ? '이건마루' : (rawBrand.includes('한솔') ? '한솔홈데코' : rawBrand);
  const categoryName = p.categories?.name || "";

  // Find matching Dongshin PDF product to enrich properties (O(1) Map lookup)
  const normCodeForDongshin = code.replace(/\s+/g, '').toUpperCase();
  const dongshinMatch = (brandName === '동신' && (categoryName === '데코타일' || !categoryName))
    ? (dongshinMap.get(normCodeForDongshin) || null)
    : null;

  const dbItem = {
    brand: brandName,
    category: categoryName,
    line: p.line || "",
    name: p.name || "",
    code: p.product_code || null
  };
  const dbKey = getMaterialMatchKey(dbItem);
  const localMatch = localMaterialsMap ? (localMaterialsMap.get(dbKey) || null) : null;

  const isSenseRay = code.startsWith('B') || (p.name || '').startsWith('KCC 센스레이') || p.line === '센스레이';

  let rawImg = p.image_url || null;
  const normCodeCheck = code.replace(/\s+/g, '').toUpperCase();
  const hasOwnCodeInImg = normCodeCheck && rawImg && rawImg.toUpperCase().includes(normCodeCheck);
  if (isSenseRay && rawImg && !hasOwnCodeInImg && (rawImg.includes('/KCC_pro/') || rawImg.includes('KCC_pro') || rawImg.includes('센스타일') || rawImg.includes('TS55'))) {
    rawImg = null;
  }

  const rawLineCandidate = p.line || (localMatch && localMatch.line) || "";
  const validLine = (rawLineCandidate && !isSentenceDescription(rawLineCandidate)) ? rawLineCandidate : "";

  const rawDesc = String(p.description || "").trim();
  const rawSlug = String(p.slug || "").trim();
  const rawImgPath = String(p.image_url || "").trim();
  const rawName = String(p.name || "").trim();
  const cleanName = rawName || code;

  // Accurately determine line, series, and collection
  let resolvedLine = validLine;
  if (!resolvedLine && (brandName.includes('동화') || categoryName === '마루')) {
    resolvedLine = p.description || p.line || '';
  }
  let resolvedSeries = p.series || (localMatch && localMatch.series) || "";
  let resolvedCollection = p.collection || (localMatch && localMatch.collection) || "";

  if (categoryName === '벽지') {
    const combinedWallText = `${rawDesc} ${rawSlug} ${rawImgPath} ${cleanName}`;
    if (combinedWallText.includes('디아망')) {
      resolvedLine = '디아망';
      resolvedSeries = '디아망';
      resolvedCollection = '디아망';
    } else if (combinedWallText.includes('베스트') || combinedWallText.includes('베스띠')) {
      resolvedLine = '베스띠';
      resolvedSeries = '베스띠';
      resolvedCollection = '베스띠';
    } else if (combinedWallText.includes('테라피')) {
      resolvedLine = '테라피';
      resolvedSeries = '테라피';
      resolvedCollection = '테라피';
    } else if (combinedWallText.includes('휘앙세')) {
      resolvedLine = '휘앙세';
      resolvedSeries = '휘앙세';
      resolvedCollection = '휘앙세';
    }
  }

  const mapped = {
    id: p.slug || String(p.id),
    product_id: p.id,
    sort_order: p.sort_order || 0,
    code: code,
    name: cleanName,
    brand: brandName,
    category: categoryName,
    price: p.price || 0,
    thickness: p.thickness || "",
    specs: {
      thickness: p.thickness || "",
      size: p.size_text || "",
      packing: p.unit || ""
    },
    thumbnail: rawImg,
    image: rawImg,
    line: resolvedLine,
    series: resolvedSeries,
    collection: resolvedCollection,
    description: p.description || "",
    featured: p.is_featured || false,
    active: p.is_active ?? true
  };

  if (dongshinMatch) {
    mapped.collection = dongshinMatch.collection;
    mapped.series = dongshinMatch.series;
    mapped.catalog = dongshinMatch.catalog;
    mapped.productName = dongshinMatch.productName;
    mapped.name = dongshinMatch.code;
    mapped.code = dongshinMatch.code;
    mapped.line = dongshinMatch.line || mapped.line;
    mapped.subCategory = dongshinMatch.subCategory || mapped.subCategory;
    if (dongshinMatch.thumbnail) {
      mapped.thumbnail = dongshinMatch.thumbnail;
      mapped.image = dongshinMatch.image || dongshinMatch.thumbnail;
    }
    if (dongshinMatch.images && dongshinMatch.images.length > 0) {
      mapped.images = dongshinMatch.images;
      mapped.galleryImages = dongshinMatch.galleryImages || dongshinMatch.images;
    }
  }

  if (localMatch) {
    if (localMatch.slug === p.slug && p.slug?.startsWith('yuseong-fineo-unique-')) {
      for (const field of ['images', 'detailImages', 'descriptionImages', 'cautionImages', 'samplebook_pdf', 'samplebook_cover']) {
        mapped[field] = localMatch[field];
      }
      mapped.slug = p.slug;
      mapped.size_text = p.size_text;
      mapped.unit = p.unit;
      mapped.specs.packing = localMatch.specs?.packing || p.unit;
      if (!Number(p.price)) {
        mapped.price_status = 'inquiry';
        mapped.isPriceInquiry = true;
      }
    }
    mapped.collection = mapped.collection || localMatch.collection;
    mapped.series = mapped.series || localMatch.series;
    mapped.note = localMatch.note;
    mapped.catalog = localMatch.catalog;
    mapped.productName = localMatch.productName;
    if (localMatch.line && !isSentenceDescription(localMatch.line) && !mapped.line) {
      mapped.line = localMatch.line;
    }
    if (localMatch.subCategory) {
      mapped.subCategory = localMatch.subCategory;
    }
    if (localMatch.sizeOptions) {
      mapped.sizeOptions = localMatch.sizeOptions;
    }
    if (localMatch.shape) {
      mapped.shape = localMatch.shape;
    }
    if (localMatch.pattern) {
      mapped.pattern = localMatch.pattern;
    }
    for (const field of ["color", "colour", "color_name", "pattern_type", "shape_kr"]) {
      if (typeof localMatch[field] === "string") mapped[field] = localMatch[field];
    }
    if (localMatch.specs) {
      mapped.specs = {
        ...localMatch.specs,
        ...(mapped.specs || {}),
        size: mapped.specs?.size || localMatch.specs.size || '',
        thickness: mapped.specs?.thickness || localMatch.specs.thickness || '',
        packing: mapped.specs?.packing || localMatch.specs.packing || ''
      };
    }
    if (localMatch.spec_type) mapped.spec_type = localMatch.spec_type;
    if (localMatch.pattern_name) mapped.pattern_name = localMatch.pattern_name;
    if (localMatch.pattern_group) mapped.pattern_group = localMatch.pattern_group;
    if (localMatch.hasEir !== undefined) mapped.hasEir = localMatch.hasEir;
    if (localMatch.isPriceInquiry !== undefined) mapped.isPriceInquiry = localMatch.isPriceInquiry;
    if (localMatch.features) mapped.features = localMatch.features;
    if (localMatch.cautions) mapped.cautions = localMatch.cautions;
    if (localMatch.structure) mapped.structure = localMatch.structure;
    if (localMatch.keywords) mapped.keywords = localMatch.keywords;
    if (localMatch.subLine) mapped.subLine = localMatch.subLine;
    if (localMatch.family) mapped.family = localMatch.family;
    if (localMatch.package) mapped.package = localMatch.package;
    if (localMatch.hasTrueMatte !== undefined) mapped.hasTrueMatte = localMatch.hasTrueMatte;
    if (localMatch.hasTrueView !== undefined) mapped.hasTrueView = localMatch.hasTrueView;
  }

  if (mapped.category === '데코타일' && (mapped.brand === 'LX' || (mapped.brand || '').toUpperCase().includes('LX'))) {
    const codeUpper = String(mapped.code || '').toUpperCase();
    const rawDescUpper = String(p.description || '').toUpperCase();
    if (/^PT[TW]\d{4}$/i.test(codeUpper) || rawDescUpper.includes('프레스티지') || rawDescUpper.includes('PRESTG')) {
      mapped.line = '프레스티지';
      mapped.subLine = mapped.subLine || '프레스티지 5T';
      mapped.series = mapped.series || '프레스티지 5T (PRESTG)';
      mapped.family = mapped.family || '프레스티지';
    } else if (/^DE[TW]\d{4}$/i.test(codeUpper) || rawDescUpper.includes('에코노플러스')) {
      mapped.line = '에코노플러스';
    }
  }

  if (mapped.category === '데코타일' && (mapped.brand === 'KCC' || (mapped.brand || '').includes('KCC'))) {
    // Keep the SKU's pack label even when the line-level display specs are normalized.
    mapped.catalogPacking = p.unit || "";
    mapped.line = getKccLineup(mapped);
    if (mapped.line.includes('프로')) {
      mapped.series = '센스타일 프로';
      mapped.collection = '센스타일';
    } else if (mapped.line.includes('트랜디')) {
      mapped.series = '센스타일 트랜디';
      mapped.collection = '센스타일';
    } else if (mapped.line.includes('센스레이')) {
      mapped.series = '센스레이';
      mapped.collection = '센스레이';
    } else {
      mapped.series = '센스타일';
      mapped.collection = '센스타일';
    }
  }

  if (mapped.category === '마루') {
    const typeLine = getMaterialTypeAndLine({
      ...mapped,
      description: p.description,
      slug: p.slug
    });
    mapped.materialType = typeLine.materialType || '강마루';
    mapped.displayLine = typeLine.displayLine || mapped.line;
  }

  const soldOut = isProductSoldOut(mapped) || isProductSoldOut(p);
  mapped.is_sold_out = soldOut;
  mapped.isSoldOut = soldOut;
  mapped.description = cleanProductDescription(mapped.description || p.description);

  return normalizeProductDetails(mapped);
}

// Product data can contain both a swatch thumbnail entry and an interior/detail
// photo entry for the same code. Keep only one listing card, preferring the swatch.
const listingImagePriority = (product) => {
  let url = String(
    product?.thumbnail_url || product?.thumbnail || product?.image_url || product?.image || ''
  );
  try {
    url = decodeURIComponent(url);
  } catch {
    // ignore decode error
  }
  // High-resolution pattern/texture swatch (with (2) or full swatch) takes top priority
  if (/\(2\)\.(?:png|jpg|webp)$/i.test(url)) return 4;
  if (/duo\s*texture/i.test(url) && !/kang\s*texture/i.test(url)) return 3;
  if (/(?:thumbnail[_/-]?image|(?:^|[/_-])thumb(?:nail)?(?:[/_-]|$))/i.test(url)) return 2;
  if (/(?:detail[_/-]?image|(?:^|[/_-])detail(?:[/_-]|$))/i.test(url)) return 0;
  return 1;
};

export function deduplicateProducts(productList) {
  if (!Array.isArray(productList)) return [];
  const seenProducts = new Map();
  const deduplicatedProducts = [];

  for (const m of productList) {
    if (!m) continue;
    const brand = normalizeText(m.brand).replace(/글라스$/g, '').replace(/하우시스$/g, '');
    const category = normalizeText(m.category);
    const line = normalizeText(m.line);
    const name = normalizeText(m.name || m.productName);
    let code = normalizeText(m.code || m.product_code)
      .replace(/\(\d+(?:\.\d+)?t\)$/i, "");

    const isDongwha = brand.includes('동화') || brand.includes('dongwha');
    if (isDongwha) {
      code = code.replace(/\s*\(2\)\s*$/i, '')
                 .replace(/\s*\(kang\s*texture\)\s*$/i, '')
                 .replace(/\s*\(duo\s*texture\)\s*$/i, '')
                 .trim();
    }

    const id = m.id || m.product_id;

    let key = "";
    if (code) {
      if (isDongwha) {
        const normTypeLine = getMaterialTypeAndLine(m);
        key = brand + "_" + category + "_" + (normTypeLine.displayLine || line) + "_" + code;
      } else {
        key = brand + "_" + category + "_" + code;
      }
    } else if (name) {
      key = brand + "_" + category + "_" + line + "_" + name;
    } else {
      key = brand + "_" + category + "_id_" + id;
    }

    if (seenProducts.has(key)) {
      const index = seenProducts.get(key);
      const existing = deduplicatedProducts[index];
      const incomingPreferred = listingImagePriority(m) > listingImagePriority(existing);
      const preferred = incomingPreferred ? m : existing;
      const other = incomingPreferred ? existing : m;
      const merged = { ...preferred };

      // Clean (2) and texture tags from code and name
      if (isDongwha) {
        if (merged.code) merged.code = merged.code.replace(/\s*\(2\)\s*$/i, '').replace(/\s*\(kang\s*texture\)\s*$/i, '').replace(/\s*\(duo\s*texture\)\s*$/i, '').trim();
        if (merged.name) merged.name = merged.name.replace(/\s*\(2\)\s*$/i, '').replace(/\s*\(kang\s*texture\)\s*$/i, '').replace(/\s*\(duo\s*texture\)\s*$/i, '').trim();
      }

      // Merge images safely: preferred thumbnail first, then others
      const imgSet = new Set();
      const addImg = (u) => { if (u && typeof u === 'string' && u.trim() && !u.includes('no-image')) imgSet.add(u.trim()); };
      addImg(preferred.thumbnail);
      addImg(preferred.image);
      (preferred.images || []).forEach(addImg);
      addImg(other.thumbnail);
      addImg(other.image);
      (other.images || []).forEach(addImg);
      if (imgSet.size > 0) {
        merged.images = Array.from(imgSet);
      }

      // Retain details and option lists from the other entry where necessary.
      if (other.sizeOptions?.length > (merged.sizeOptions?.length || 0)) {
        merged.sizeOptions = other.sizeOptions;
      }
      for (const field of ['price', 'specs', 'line', 'collection', 'series', 'catalog',
        'productName', 'shape', 'pattern', 'description']) {
        if ((merged[field] == null || merged[field] === '' ||
             (field === 'price' && merged[field] === 0)) && other[field] != null) {
          merged[field] = other[field];
        }
      }
      deduplicatedProducts[index] = merged;
    } else {
      if (isDongwha) {
        if (m.code) m.code = m.code.replace(/\s*\(2\)\s*$/i, '').replace(/\s*\(kang\s*texture\)\s*$/i, '').replace(/\s*\(duo\s*texture\)\s*$/i, '').trim();
        if (m.name) m.name = m.name.replace(/\s*\(2\)\s*$/i, '').replace(/\s*\(kang\s*texture\)\s*$/i, '').replace(/\s*\(duo\s*texture\)\s*$/i, '').trim();
      }
      seenProducts.set(key, deduplicatedProducts.length);
      deduplicatedProducts.push(m);
    }
  }

  return deduplicatedProducts;
}

export function withTimeout(promise, ms = 12000) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('REQUEST_TIMEOUT');
      err.name = 'TimeoutError';
      reject(err);
    }, ms);
  });

  return Promise.race([
    promise,
    timeoutPromise
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

let cachedMappedLocalMaterials = null;
async function getMappedLocalMaterials() {
  if (cachedMappedLocalMaterials) return cachedMappedLocalMaterials;
  const rawLocalMaterials = await getLocalMaterials();
  const mappedLocal = (rawLocalMaterials || []).map(m => {
    const mapped = {
      id: m.id || m.code,
      code: m.code || "",
      name: m.name || "",
      brand: m.brand || "",
      category: m.category || "",
      price: m.price || 0,
      thickness: m.thickness || "",
      specs: m.specs || {
        thickness: m.thickness || "",
        size: "",
        packing: ""
      },
      thumbnail: m.thumbnail || null,
      image: m.thumbnail || m.image || null,
      images: m.images || [],
      line: m.line || "",
      type: m.type || "",
      active: m.active ?? true
    };

    if (m.collection) mapped.collection = m.collection;
    if (m.series) mapped.series = m.series;
    if (m.subCategory) mapped.subCategory = m.subCategory;
    if (m.catalog) mapped.catalog = m.catalog;
    if (m.productName) mapped.productName = m.productName;
    if (m.shape) mapped.shape = m.shape;
    if (m.shape_kr) mapped.shape_kr = m.shape_kr;
    if (m.family) mapped.family = m.family;
    if (m.common_intro) mapped.common_intro = m.common_intro;
    if (m.shape_intro) mapped.shape_intro = m.shape_intro;
    if (m.pattern) mapped.pattern = m.pattern;
    if (m.spec_type) mapped.spec_type = m.spec_type;
    if (m.pattern_name) mapped.pattern_name = m.pattern_name;
    if (m.pattern_group) mapped.pattern_group = m.pattern_group;
    if (m.size) mapped.size = m.size;
    if (m.spec) mapped.spec = m.spec;
    if (m.size_text) mapped.size_text = m.size_text;
    if (m.package) mapped.package = m.package;
    if (m.unit) mapped.unit = m.unit;
    if (m.features) mapped.features = m.features;
    if (m.hasTrueMatte !== undefined) mapped.hasTrueMatte = m.hasTrueMatte;
    if (m.hasTrueView !== undefined) mapped.hasTrueView = m.hasTrueView;
    if (m.hasEir !== undefined) mapped.hasEir = m.hasEir;
    if (m.isPriceInquiry !== undefined) mapped.isPriceInquiry = m.isPriceInquiry;
    if (m.subLine) mapped.subLine = m.subLine;
    if (m.slug) mapped.slug = m.slug;
    if (m.price_status) mapped.price_status = m.price_status;
    if (m.detailImages) mapped.detailImages = m.detailImages;
    if (m.descriptionImages) mapped.descriptionImages = m.descriptionImages;
    if (m.cautionImages) mapped.cautionImages = m.cautionImages;
    if (m.cautions) mapped.cautions = m.cautions;
    if (m.structure) mapped.structure = m.structure;
    if (m.keywords) mapped.keywords = m.keywords;
    if (m.description) mapped.description = m.description;
    if (m.specs && m.specs.area) {
      if (!mapped.specs) mapped.specs = {};
      mapped.specs.area = m.specs.area;
    }

    const soldOut = isProductSoldOut(mapped) || isProductSoldOut(m);
    mapped.is_sold_out = soldOut;
    mapped.isSoldOut = soldOut;

    return normalizeProductDetails(mapped);
  });
  cachedMappedLocalMaterials = deduplicateProducts(mappedLocal);
  return cachedMappedLocalMaterials;
}

export function getCachedFilteredProducts({ category, brand, thickness, searchText, page = 0, pageSize = 2000 }) {
  const safePage = Math.max(0, Number(page) || 0);
  const safePageSize = Math.max(1, Number(pageSize) || 2000);
  const cacheKey = `${category || 'all'}:${brand || 'all'}:${thickness || 'all'}:${searchText || ''}:${safePage}:${safePageSize}`;
  return filteredProductsCache.get(cacheKey) || null;
}

export async function fetchFilteredProducts({ category, brand, thickness, searchText, page = 0, pageSize = 2000, signal }) {
  const safePage = Math.max(0, Number(page) || 0);
  const safePageSize = Math.max(1, Number(pageSize) || 2000);

  const checkAbort = () => {
    if (signal?.aborted) {
      const abortErr = new Error('aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
  };
  checkAbort();

  const cacheKey = `${category || 'all'}:${brand || 'all'}:${thickness || 'all'}:${searchText || ''}:${safePage}:${safePageSize}`;
  if (filteredProductsCache.has(cacheKey)) {
    return filteredProductsCache.get(cacheKey);
  }

  const getLocalFallbackResult = async () => {
    const allMapped = await getMappedLocalMaterials();
    const filtered = filterLocalProducts(allMapped, { category, brand, thickness, searchText });
    const from = safePage * safePageSize;
    const paged = filtered.slice(from, from + safePageSize);
    const result = [...paged];
    result.items = paged;
    result.totalCount = filtered.length;
    result.hasMore = from + paged.length < filtered.length;
    paged.forEach(item => setCachedProduct(item));
    return result;
  };

  if (!supabase) {
    const result = await getLocalFallbackResult();
    filteredProductsCache.set(cacheKey, result);
    return result;
  }

  // Deduplicate concurrent requests for the same cacheKey (including React StrictMode double-mounts)
  if (filteredProductsCache.has(`inflight:${cacheKey}`)) {
    const sharedRes = await filteredProductsCache.get(`inflight:${cacheKey}`);
    checkAbort();
    return sharedRes;
  }

  const fetchPromise = (async () => {
    try {
      const from = safePage * safePageSize;
      const to = from + safePageSize - 1;

      const buildQuery = () => {
        let query = supabase
          .from('products')
          .select(`
            id, slug, name, product_code, price, thickness, size_text, unit, image_url, description, is_featured, is_active, sort_order,
            categories!inner ( id, name ),
            brands!inner ( id, name )
          `, { count: 'exact' })
          .eq('is_active', true);

        if (searchText) {
          const s = searchText.trim();
          query = query.or(`name.ilike.%${s}%,product_code.ilike.%${s}%,description.ilike.%${s}%`);
        } else {
          if (category && category !== 'all') {
            query = query.eq('categories.name', category);
          }
          if (brand && brand !== 'all') {
            const b = brand.toUpperCase();
            if (b === 'LX') {
              query = query.or('name.ilike.%LX%,name.ilike.%LG%', { foreignTable: 'brands' });
            } else if (b === 'DID') {
              query = query.or('name.ilike.%DID%,name.ilike.%디아이디%', { foreignTable: 'brands' });
            } else if (b === '신한') {
              query = query.like('brands.name', '%신한%');
            } else if (b === '현대' || b === '현대벽지') {
              query = query.like('brands.name', '%현대%');
            } else if (b === '어반') {
              query = query.or('name.ilike.%어반%,name.ilike.%URBAN%', { foreignTable: 'brands' });
            } else if (b.includes('이건')) {
              query = query.or('name.ilike.%이건%,name.ilike.%이건마루%', { foreignTable: 'brands' });
            } else if (b.includes('한솔')) {
              query = query.or('name.ilike.%한솔%,name.ilike.%한솔홈데코%', { foreignTable: 'brands' });
            } else {
              query = query.ilike('brands.name', `%${brand}%`);
            }
          }
          if (category === '장판' && thickness && thickness !== 'all') {
            query = query.eq('thickness', thickness);
          }
        }

        query = query.order('sort_order', { ascending: true }).order('id', { ascending: false });
        return query.range(from, to);
      };

      // Pre-load local materials map in parallel if needed for enrichment
      const localMapPromise = localMaterialsMap ? Promise.resolve() : getLocalMaterials().catch(() => {});

      // Attempt 1 with 2500ms soft timeout, plus 1 automatic retry on transient network error
      let res = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        let timerId;
        const softTimer = new Promise(resolve => {
          timerId = setTimeout(() => resolve({ timeout: true }), attempt === 0 ? 2500 : 2000);
        });
        try {
          res = await Promise.race([buildQuery(), softTimer]);
        } finally {
          clearTimeout(timerId);
        }
        if (res && !res.timeout && !res.error && Array.isArray(res.data)) {
          break;
        }
        if (res?.timeout) {
          break; // Don't wait another 2s if the first attempt already timed out
        }
      }

      await localMapPromise;

      if (res && !res.timeout && !res.error && res.data && Array.isArray(res.data) && res.data.length > 0) {
        let mapped = deduplicateProducts(res.data.map(mapProductRow));

        // Merge offline/local-master products that do not exist in remote Supabase table yet
        const allMappedLocal = await getMappedLocalMaterials();
        const filteredLocal = filterLocalProducts(allMappedLocal, { category, brand, thickness, searchText });
        const existingCodes = new Set(mapped.map(p => (p.code || p.product_code || '').toUpperCase()).filter(Boolean));
        const missingLocal = filteredLocal.filter(p => {
          const c = (p.code || p.product_code || '').toUpperCase();
          return !c || !existingCodes.has(c);
        });

        if (missingLocal.length > 0) {
          mapped = deduplicateProducts([...mapped, ...missingLocal]);
        }

        const totalCount = (res.count ?? res.data.length) + missingLocal.length;
        const hasMore = from + res.data.length < res.count;

        const result = [...mapped];
        result.items = mapped;
        result.totalCount = totalCount;
        result.hasMore = hasMore;

        // Pre-populate individual product cache so navigating to detail page is instantaneous
        mapped.forEach(item => setCachedProduct(item));

        filteredProductsCache.set(cacheKey, result);
        return result;
      }
    } catch (err) {
      console.warn('[fetchFilteredProducts] Supabase fetch exception or soft timeout, serving instant local fallback:', err);
    }

    // Instant local fallback when Supabase is slow or errors out
    const fallbackResult = await getLocalFallbackResult();
    return fallbackResult;
  })();

  filteredProductsCache.set(`inflight:${cacheKey}`, fetchPromise);

  try {
    const res = await fetchPromise;
    checkAbort();
    return res;
  } finally {
    filteredProductsCache.delete(`inflight:${cacheKey}`);
  }
}

function filterLocalProducts(list, { category, brand, thickness, searchText }) {
  let workingList = list;
  if (HIDE_SUB_MATERIALS) {
    workingList = workingList.filter(m => !isSubMaterialCategory(m));
  }
  if (searchText) {
    const s = searchText.trim().toLowerCase();
    return workingList.filter(m => 
      String(m.name).toLowerCase().includes(s) || 
      String(m.code).toLowerCase().includes(s) || 
      String(m.brand).toLowerCase().includes(s) ||
      String(m.line).toLowerCase().includes(s)
    );
  }
  return workingList.filter(m => {
    const catOk = !category || category === 'all' || m.category === category;
    let brandOk = false;
    if (!brand || brand === 'all') {
      brandOk = true;
    } else {
      const b = brand.toUpperCase();
      const itemBrand = (m.brand || "").toUpperCase();
      const compBrand = (m.computedBrand || "").toUpperCase();
      if (b === 'LX') {
        brandOk = itemBrand.includes("LX") || itemBrand.includes("LG") || compBrand.includes("LX");
      } else if (b === 'DID') {
        brandOk = itemBrand.includes("DID") || itemBrand.includes("디아이디");
      } else if (b === '신한') {
        brandOk = itemBrand.includes("신한");
      } else if (b === '현대' || b === '현대벽지') {
        brandOk = itemBrand.includes("현대");
      } else if (b === '어반') {
        brandOk = itemBrand.includes("어반") || itemBrand.includes("URBAN");
      } else if (b.includes('이건')) {
        brandOk = itemBrand.includes("이건") || compBrand.includes("이건");
      } else {
        brandOk = itemBrand.includes(b) || compBrand.includes(b);
      }
    }
    let thicknessOk = true;
    if (category === '장판' && thickness && thickness !== 'all') {
      thicknessOk = (m.thickness === thickness);
    }
    return catOk && brandOk && thicknessOk;
  });
}

export function clearProductCache() {
  cachedProducts = null;
  filteredProductsCache.clear();
  productDetailMemoryCache.clear();
  productDetailInflightRequests.clear();
}

let cachedBrands = [];
export async function fetchBrands() {
  if (cachedBrands.length > 0) return cachedBrands;
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from('brands').select('id, name').eq('is_active', true);
    if (error) {
      console.error('[fetchBrands Error]:', error);
      return [];
    }
    cachedBrands = data || [];
    return cachedBrands;
  } catch (err) {
    console.error('[fetchBrands Exception]:', err);
    return [];
  }
}

export async function searchProductsServer(queryText, signal, options = {}) {
  const text = String(queryText ?? '').trim();
  const limit = options.limit || 40;
  if (text) return searchMaterials(text, { ...options, limit, signal });

  signal?.throwIfAborted();
  const scope = searchScope(options);
  if (supabase) {
    const { data, error } = await liveSearchQuery(scope.category, scope.brand, signal)
      .order('id', { ascending: false }).limit(limit);
    signal?.throwIfAborted();
    if (!error) {
      return deduplicateProducts(data.map(mapProductRow).filter(item => visibleSearchProduct(item, scope)));
    }
    console.warn('[searchProductsServer] Using local catalogue:', error.message);
  }

  const items = await withTimeout(getMappedLocalMaterials(), 4000);
  signal?.throwIfAborted();
  return items.filter(item => visibleSearchProduct(item, scope)).slice(0, limit);
}

export function extractProductCodeFromParam(param) {
  if (!param) return '';
  let decoded = String(param).trim();
  try {
    decoded = decodeURIComponent(param).trim();
  } catch {
    // fallback
  }
  if (/^\d+$/.test(decoded)) return '';
  const match = decoded.match(/([a-zA-Z]{1,5}[-_\s]?\d{3,5}[a-zA-Z]*)/);
  if (match) return match[1].replace(/[-_\s]/g, '');
  const numMatch = decoded.match(/(\d{3,6}(-\d+)?)/);
  if (numMatch) return numMatch[1];
  return decoded.replace(/[-_\s]/g, '');
}

/**
 * High-performance single product detail fetcher with:
 * 1. In-memory client cache
 * 2. In-flight request deduplication
 * 3. Priority single-query lookup (direct ID query first if numeric, slug if string)
 * 4. Stale-while-revalidate support
 */
export async function fetchProductDetailBySlugOrId(routeParam, signal = null, options = {}) {
  const { forceRefresh = false } = options;
  if (!routeParam) return null;
  let slug = String(routeParam).trim();
  try { slug = decodeURIComponent(slug).trim(); }
  catch (error) { console.warn('[product-detail] malformed URL:', error); }
  if (!slug) return null;

  const abortError = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
  const checkAbort = () => { if (signal?.aborted) throw abortError(); };
  checkAbort();

  const cleanKey = slug.toLowerCase();

  // Return cached product immediately if available and not forceRefresh
  if (!forceRefresh) {
    const cached = getCachedProduct(cleanKey);
    if (cached) return cached;
  }

  // Deduplicate concurrent in-flight requests for same key (including React StrictMode double-mounts)
  if (productDetailInflightRequests.has(cleanKey)) {
    const sharedRes = await productDetailInflightRequests.get(cleanKey);
    checkAbort();
    return sharedRes;
  }

  const fetchPromise = (async () => {
    const normalizeCode = value => String(value || '').replace(/[^a-zA-Z0-9가-힣]/g, '').toLowerCase();
    const trailingCode = slug.match(/(?:^|[-_])([A-Za-z]{0,4}[-_ ]?\d{3,7}[A-Za-z]{0,4}(?:-\d{1,3})?)$/)?.[1] || '';
    const codeCandidates = [slug, trailingCode, extractProductCodeFromParam(slug)]
      .filter(value => value && value.length <= 48 && /\d/.test(value))
      .filter((value, index, all) => all.findIndex(other => normalizeCode(other) === normalizeCode(value)) === index);
    const brandHint = ['kcc', 'lx', '현대', '동신', '재영', '우성', '녹수', '이건', '동화', '구정']
      .find(brand => slug.toLowerCase().split(/[-_]/).includes(brand));
    let failureReason = 'network';

    if (supabase) {
      const controller = new AbortController();
      let networkTimer;

      const queryFields = `
        id, slug, name, product_code, price, thickness, size_text, unit, image_url, description, is_featured, is_active, sort_order,
        categories ( id, name ),
        brands ( id, name )
      `;

      const queryServer = async () => {
        // Priority 1: Numeric ID (most common from list click /materials/123)
        if (/^\d+$/.test(slug)) {
          const { data, error } = await supabase
            .from('products')
            .select(queryFields)
            .eq('id', Number(slug))
            .maybeSingle()
            .abortSignal(controller.signal);
          if (error) throw error;
          if (data) {
            return data.is_active === false ? { status: 'inactive' } : { status: 'found', row: data };
          }
        } else {
          // Priority 2: Canonical slug (e.g. /materials/kcc-sense-pro-123)
          const { data, error } = await supabase
            .from('products')
            .select(queryFields)
            .eq('slug', slug)
            .maybeSingle()
            .abortSignal(controller.signal);
          if (error) throw error;
          if (data) {
            return data.is_active === false ? { status: 'inactive' } : { status: 'found', row: data };
          }
        }

        // Priority 3: Exact product_code match
        for (const candidate of codeCandidates) {
          const { data, error } = await supabase
            .from('products')
            .select(queryFields)
            .ilike('product_code', candidate.replace(/[%_\\]/g, '\\$&'))
            .limit(10)
            .abortSignal(controller.signal);
          if (error) throw error;
          if (data && data.length > 0) {
            const matches = data.filter(row => normalizeCode(row.product_code) === normalizeCode(candidate));
            const scoped = brandHint
              ? matches.filter(row => String(row.brands?.name || '').toLowerCase().includes(brandHint))
              : matches;
            if (scoped.length >= 1) {
              const row = scoped[0];
              return row.is_active === false ? { status: 'inactive' } : { status: 'found', row };
            }
          }
        }
        return { status: 'notFound' };
      };

      const localMapPromise = localMaterialsMap ? Promise.resolve() : getLocalMaterials().catch(() => {});

      try {
        const outcome = await Promise.race([
          queryServer(),
          new Promise(resolve => {
            networkTimer = setTimeout(() => {
              controller.abort();
              resolve({ status: 'timeout' });
            }, 3000);
          })
        ]);
        await localMapPromise;
        if (outcome?.status === 'found') {
          const mapped = mapProductRow(outcome.row);
          setCachedProduct(mapped);
          return mapped;
        }
        if (outcome?.status === 'inactive') {
          return { __inactive: true };
        }
        if (outcome?.status === 'notFound') {
          failureReason = 'notFound';
        } else {
          failureReason = 'timeout';
        }
      } catch (error) {
        console.warn('[product-detail] server failed, trying local exact match:', error);
      } finally {
        clearTimeout(networkTimer);
        controller.abort();
      }
    }

    // Local fallback check if Supabase is offline
    let localTimer;
    try {
      const localResult = await Promise.race([
        getLocalMaterials().then(items => ({ items })),
        new Promise(resolve => {
          localTimer = setTimeout(() => resolve({ timedOut: true }), 2000);
        })
      ]);
      if (localResult.timedOut) {
        throw Object.assign(new Error('상품 조회 시간이 초과되었습니다. 다시 시도해 주세요.'), { name: 'TimeoutError' });
      }
      const items = Array.isArray(localResult.items) ? localResult.items : [];
      const active = row => row && row.active !== false && row.is_active !== false;
      const localMatch = items.find(row => active(row) && [row.slug, row.id, row.code]
        .some(value => value != null && String(value).toLowerCase() === slug.toLowerCase()));
      const fallback = failureReason === 'notFound' ? null :
        [maruFallback,woodFallback].find(map => Object.hasOwn(map,slug));
      const exact = localMatch || fallback?.[slug];
      const byCode = exact ? null : items.find(row => active(row) && row.code
        && codeCandidates.some(code => normalizeCode(code) === normalizeCode(row.code))
        && (!brandHint || String(row.brand || '').toLowerCase().includes(brandHint)));
      if (exact || byCode) {
        const mapped = normalizeProductDetails(exact || byCode);
        setCachedProduct(mapped);
        return mapped;
      }

      // Check LX 2025 Catalog Fallback (for products pending admin catalog DB registration)
      const lxCat = getLxCatalogProduct({ slug, code: slug, name: slug });
      if (lxCat) {
        const catalogFallbackProduct = {
          id: `lx-${lxCat.cleanCode.toLowerCase()}`,
          code: lxCat.code,
          product_code: lxCat.code,
          name: lxCat.name,
          slug: `데코타일-lx-${lxCat.lineup.toLowerCase()}-${lxCat.cleanCode.toLowerCase()}`,
          brand: 'LX하우시스',
          category: '데코타일',
          line: lxCat.lineupName,
          shape: lxCat.shape,
          thickness: lxCat.thickness,
          size: lxCat.size,
          pattern: lxCat.pattern,
          specs: {
            thickness: lxCat.thickness,
            size: lxCat.size,
            pcs_per_box: lxCat.pcsPerBox,
            packing: `${lxCat.pcsPerBox}장 / BOX`,
            area: lxCat.areaPerBox,
            box_pyeong: lxCat.pyeongPerBox
          },
          price: 0,
          thumbnail: lxCat.primaryImage || '/images/no-image.svg',
          is_active: true,
          catalog_source: '2025 LX하우시스 공식 카탈로그'
        };
        const mapped = normalizeProductDetails(catalogFallbackProduct);
        setCachedProduct(mapped);
        return mapped;
      }

      if (!supabase || failureReason === 'notFound') return null;

      const err = new Error('상품 서버에 연결하지 못했습니다. 다시 시도해 주세요.');
      err.name = failureReason === 'timeout' ? 'TimeoutError' : 'NetworkError';
      throw err;
    } finally {
      clearTimeout(localTimer);
    }
  })();

  productDetailInflightRequests.set(cleanKey, fetchPromise);

  try {
    const res = await fetchPromise;
    checkAbort();
    return res;
  } finally {
    productDetailInflightRequests.delete(cleanKey);
  }
}

// High-performance search cache with TTL: 5 minutes & in-flight deduplication
const searchMaterialsCache = new Map();
const searchMaterialsInflight = new Map();
const SEARCH_CACHE_TTL = 5 * 60 * 1000;

function searchScope(options = {}) {
  const filter = value => value && !['all', '전체'].includes(value) ? value : null;
  return {
    category: filter(options.category),
    brand: filter(options.brand),
    thickness: filter(options.thickness)
  };
}

function searchCacheKey(text, scope) {
  return JSON.stringify([text.normalize('NFKC').trim().toLowerCase(), scope]);
}

function visibleSearchProduct(item, { category, brand, thickness }) {
  return item && item.active !== false && item.is_active !== false
    && !(HIDE_SUB_MATERIALS && isSubMaterialCategory(item))
    && (!category || item.category === category)
    && (!brand || matchesSearchBrand(item.brand, brand))
    && (!thickness || matchesSearchThickness(item, thickness));
}

const searchProductFields = `
  id, slug, name, product_code, price, thickness, size_text, unit, image_url, description, is_featured, is_active, sort_order,
  categories!inner ( id, name ),
  brands!inner ( id, name )
`;

function liveSearchQuery(category, brand, signal) {
  let request = supabase.from('products').select(searchProductFields).eq('is_active', true);
  if (category) request = request.eq('categories.name', category);
  if (brand) {
    const aliases = getSearchBrandAliases(brand).filter(alias => /^[\p{L}\p{N}& -]+$/u.test(alias));
    // A brand with unsupported URL punctuation is still checked by visibleSearchProduct.
    if (aliases.length) {
      request = request.or(aliases.map(alias => `name.ilike.${alias}`).join(','), { referencedTable: 'brands' });
    }
  }
  return signal ? request.abortSignal(signal) : request;
}

function productCandidateConditions(parsed) {
  const code = parsed.terms.find(term => term.type === 'code');
  if (code) {
    return [`product_code.ilike.%${[...code.value].join('%')}%`];
  }

  const literal = parsed.terms.find(term => term.type === 'named' || term.type === 'text');
  const conditions = new Set();
  const canUsePattern = value => /^[\p{L}\p{N}.&× -]+$/u.test(value);
  const add = (value, columns) => {
    if (!canUsePattern(value)) return;
    const pattern = value.trim().replace(/[\s-]+/g, '%');
    for (const column of columns) conditions.add(`${column}.ilike.%${pattern}%`);
  };
  for (const term of literal ? [literal] : parsed.terms) {
    if (term.type === 'lineup') {
      for (const keyword of term.lineup.dbKeywords) {
        add(keyword, ['name', 'description', 'slug', 'product_code']);
      }
    } else if (term.type === 'size') {
      for (const side of term.value === '450각' ? ['450', '457'] : ['600']) {
        add(side, ['size_text', 'name', 'description']);
      }
    } else if (term.type === 'thickness') {
      add(String(term.value), ['thickness', 'name', 'description']);
    } else if (term.type !== 'category' && term.type !== 'brand') {
      for (const alias of term.candidates || term.aliases) {
        add(alias, term.type === 'named' ? ['name', 'slug'] : ['name', 'description', 'slug']);
      }
    }
  }
  return [...conditions];
}

export function getCachedSearchMaterials(queryText, options = {}) {
  const text = String(queryText ?? '').trim();
  if (!text) return null;
  const cached = searchMaterialsCache.get(searchCacheKey(text, searchScope(options)));
  if (!cached || Date.now() - cached.timestamp >= SEARCH_CACHE_TTL) return null;
  return options.limit ? cached.data.slice(0, options.limit) : cached.data;
}

export async function searchMaterials(queryText, optionsOrSignal = null) {
  const text = String(queryText ?? '').trim();
  const options = optionsOrSignal && 'aborted' in optionsOrSignal
    ? { signal: optionsOrSignal } : optionsOrSignal || {};
  const { signal, limit } = options;
  signal?.throwIfAborted();
  if (!text) return [];

  const scope = searchScope(options);
  const cacheKey = searchCacheKey(text, scope);
  const cached = getCachedSearchMaterials(text, options);
  if (cached) return cached;

  let pending = searchMaterialsInflight.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const parsed = parseSearchQuery(text);
      if (!parsed.terms.length) return [];

      const localPromise = getMappedLocalMaterials();
      let remoteRows = null;
      if (supabase) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const conditions = productCandidateConditions(parsed);
          const pageSize = 1000;
          const rows = [];
          for (let from = 0; ; from += pageSize) {
            let request = liveSearchQuery(scope.category || parsed.detectedCategory, scope.brand || parsed.detectedBrand, controller.signal);
            if (conditions.length) request = request.or(conditions.join(','));
            const { data, error } = await request.order('id').range(from, from + pageSize - 1);
            if (error) throw error;
            rows.push(...data);
            if (data.length < pageSize) break;
          }
          remoteRows = rows;
        } catch (error) {
          console.warn('[searchMaterials] Using local catalogue:', error.message);
        } finally {
          clearTimeout(timer);
        }
      }

      // A successful product-code lookup uses the live registration status.
      // Text searches also include catalogues kept in the storefront bundle.
      const local = await withTimeout(localPromise, 4000);
      const codeOnly = parsed.terms.length === 1 && parsed.isCodeQuery;
      const liveProducts = (remoteRows || []).map(mapProductRow);
      const liveIds = new Set(liveProducts.map(item => item.id));
      const eligibleLocal = remoteRows && codeOnly ? [] : local.filter(item => !liveIds.has(item.id));
      const ranked = deduplicateProducts(
        [...liveProducts, ...eligibleLocal].filter(item => visibleSearchProduct(item, scope))
      )
        .map(item => ({ item, score: scoreProduct(item, text, parsed) }))
        .filter(entry => entry.score > 0)
        .sort((a, b) => b.score - a.score
          || Number(isProductSoldOut(a.item)) - Number(isProductSoldOut(b.item))
          || compareProductRecommendationPriority(a.item, b.item, scope.category)
          || String(a.item.code || '').localeCompare(String(b.item.code || ''), 'ko'))
        .map(entry => entry.item);

      ranked.forEach(setCachedProduct);
      if (remoteRows || !supabase) {
        searchMaterialsCache.delete(cacheKey);
        if (searchMaterialsCache.size >= 64) {
          searchMaterialsCache.delete(searchMaterialsCache.keys().next().value);
        }
        searchMaterialsCache.set(cacheKey, { data: ranked, timestamp: Date.now() });
      }
      return ranked;
    })().finally(() => searchMaterialsInflight.delete(cacheKey));
    searchMaterialsInflight.set(cacheKey, pending);
  }

  const results = await pending;
  signal?.throwIfAborted();
  return limit ? results.slice(0, limit) : results;
}


// Appearance filtering must see all pages, not just the first PostgREST page.
// The same catalog scope is reused as the user changes colour/pattern.
const appearanceScopeCache = new Map();
export function getCachedAppearanceProducts(options = {}) {
  const entry = appearanceScopeCache.get(JSON.stringify(searchScope(options)));
  return entry && Date.now() - entry.timestamp < 120000 ? entry.result : null;
}
export async function fetchAppearanceProducts(options = {}) {
  const { signal } = options;
  signal?.throwIfAborted();
  const scope = searchScope(options);
  const key = JSON.stringify(scope);
  const cached = getCachedAppearanceProducts(options);
  if (cached) return cached;
  const localPromise = getMappedLocalMaterials();
  let remoteRows = null;
  if (supabase) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(abort, 12000);
    try {
      const rows = [];
      const size = 500;
      for (let from = 0; ; from += size) {
        const { data, error } = await liveSearchQuery(scope.category, scope.brand, controller.signal)
          .order("id").range(from, from + size - 1);
        if (error || !Array.isArray(data)) throw error || new Error("Invalid product response");
        rows.push(...data);
        if (data.length < size) break;
      }
      remoteRows = rows;
    } catch (error) {
      signal?.throwIfAborted();
      console.warn("[fetchAppearanceProducts] Local catalogue fallback:", error.message);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  const local = await withTimeout(localPromise, 4000);
  signal?.throwIfAborted();
  const live = (remoteRows || []).map(mapProductRow);
  const identity = item => String(item.brand || "").trim().toLowerCase() + "|" + item.category + "|" + String(item.code || item.product_code || item.id).replace(/\s+/g, "").toUpperCase();
  const remoteKeys = new Set(live.map(identity));
  const items = deduplicateProducts([...live, ...local.filter(item => !remoteKeys.has(identity(item)))].filter(item => visibleSearchProduct(item, scope)));
  items.forEach(setCachedProduct);
  const result = { items, totalCount: items.length, catalogueOnly: remoteRows === null };
  if (remoteRows) {
    if (appearanceScopeCache.size >= 16) appearanceScopeCache.delete(appearanceScopeCache.keys().next().value);
    appearanceScopeCache.set(key, { result, timestamp: Date.now() });
  }
  return result;
}
