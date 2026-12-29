import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { REVIEWED_PHOTO_COPIES } from '../../src/data/seoCanonicalProduct.mjs';
import { getUniCatalogSpec } from '../../src/utils/uniCatalogSpecs.js';

const SCHEMA_VERSION = 2;
const SNAPSHOT_RELATIVE_PATH = '.seo-build/catalog.json';
const SOURCE_MODULES = [
  { file: 'src/data/materials.db.js', exported: 'materials' },
  { file: 'src/data/fineoUniqueMaterials.generated.js', exported: 'fineoUniqueMaterials' },
];
const VISIBILITY_MODULE = 'src/config/categoryConfig.js';
const SOURCE_PATHS = [...SOURCE_MODULES.map(source => source.file), VISIBILITY_MODULE];
// Only fields present on the audited products schema. Prices and private data are excluded.
const DATABASE_SELECT = [
  'id', 'slug', 'name', 'product_code', 'code', 'brand', 'category',
  'brand_id', 'category_id', 'thickness', 'size_text', 'unit', 'image_url',
  'description', 'is_active', 'created_at', 'updated_at',
  'brands(id,name,is_active)', 'categories(id,name,is_active)',
].join(',');
const text = value => value == null ? '' : String(value).trim();
const normalized = value => text(value).normalize('NFC').replace(/\s+/g, '').toLowerCase();
const digest = value => createHash('sha256').update(value).digest('hex');
const fingerprintField = value => value == null ? '~' : Buffer.from(String(value), 'utf8').toString('hex');
const fingerprintDate = value => value == null ? null : new Date(value).toISOString();
// Same field order/encoding as scripts/seoCatalogFingerprint.sql (anonymous public rows only).
export function seoDatabaseFingerprint(rows) {
  return digest(rows.map(p=>[p.id,p.slug,p.name,p.product_code,p.code,p.brand,p.category,p.brand_id,p.category_id,p.thickness,p.size_text,p.unit,p.image_url,p.description,p.is_active,fingerprintDate(p.created_at),fingerprintDate(p.updated_at),p.brands?.id,p.brands?.name,p.brands?.is_active,p.categories?.id,p.categories?.name,p.categories?.is_active].map(fingerprintField).join(':')).join('\n'));
}
export function createSeoStatus(snapshot, cases) {
  return {schemaVersion: snapshot.schemaVersion, sourceCommit: snapshot.sourceCommit, generatedAt: snapshot.generatedAt,
    mode: snapshot.mode, databaseRowCount: snapshot.databaseRowCount, publicProductCount: snapshot.publicProductCount,
    databaseFingerprint: snapshot.databaseFingerprint, catalogHash: snapshot.catalogHash,
    publishedCaseCount: cases.length, publicCaseFingerprint: seoPublicCaseFingerprint(cases)};
}
export function seoPublicCaseFingerprint(rows) {
  return digest([...rows].sort((a,b)=>Number(a.id)-Number(b.id)).map(c=>[
    c.id,c.title,c.location,c.category,c.material_summary,c.product_id,c.main_image_url,c.description,c.constructed_at,c.product_slug,c.product_code,
    (c.image_urls||[]).map(fingerprintField).join(',')
  ].map(v=>fingerprintField(v ?? '')).join(':')).join('\n'));
}
const normalizedBrand = value => {
  const brand = normalized(value).replace(/글라스$/u, '').replace(/하우시스$/u, '');
  if (brand === '이건') return '이건마루';
  if (brand.includes('한솔')) return '한솔홈데코';
  return brand;
};

export function isSafeSeoRouteKey(value) {
  const key = text(value);
  return Boolean(key) && key !== '.' && key !== '..'
    && Buffer.byteLength(key, 'utf8') <= 240
    && !/[\u0000-\u001f\u007f/\\%<>:"|?*#]/u.test(key);
}

function requireRouteKey(value, label) {
  const key = text(value);
  if (!isSafeSeoRouteKey(key)) throw new Error(`Invalid SEO route key (${label}). Fix the product identifier before building.`);
  return key;
}

export function validSeoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T| |$)/.test(value)) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value.slice(0, 10)) return undefined;
  return date.toISOString();
}

function safeImage(value) {
  const candidate = text(value);
  if (!candidate) return '';
  if (candidate.startsWith('/') && !candidate.startsWith('//') && !/[\u0000-\u001f\\]/u.test(candidate)) return candidate;
  try {
    const url = new URL(candidate);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function publicSpecs(value) {
  const specs = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return Object.fromEntries(['size', 'thickness', 'packing', 'area', 'adhesive']
    .filter(key => text(specs[key])).map(key => [key, text(specs[key])]));
}

function identity(product) {
  const brand = normalizedBrand(product.brand);
  const category = normalized(product.category);
  const code = normalized(product.code);
  return brand && category && code ? JSON.stringify([brand, category, code]) : null;
}

function localProduct(row, index) {
  const id = requireRouteKey(row.id || row.slug || row.code, `local row ${index}`);
  return {
    id,
    code: text(row.code || row.product_code),
    name: text(row.name || row.product_name || row.code || id),
    brand: text(row.brand || row.brandName),
    category: text(row.category),
    line: text(row.line || row.line_name),
    thickness: text(row.thickness || row.specs?.thickness),
    size_text: text(row.size_text || row.specs?.size || row.spec),
    unit: text(row.unit),
    thumbnail: safeImage(row.thumbnail || row.image_url || row.image),
    description: text(row.description),
    specs: publicSpecs(row.specs),
    updated_at: validSeoDate(row.updated_at),
    created_at: validSeoDate(row.created_at),
    _active: row.active !== false && row.is_active !== false,
    _exactKeys: [...new Set([row.id, row.slug, row.product_id].map(text).filter(Boolean))],
    _candidateAliases: [...new Set([row.id, row.slug, row.product_id, row.code].map(text).filter(Boolean))],
  };
}

function databaseProduct(row, index) {
  if (typeof row.is_active !== 'boolean') throw new Error(`Missing boolean is_active in database row ${index}; refusing an incomplete public catalog.`);
  const databaseId = text(row.id);
  if (!/^\d+$/.test(databaseId)) throw new Error(`Expected a numeric database product id at row ${index}.`);
  const id = requireRouteKey(row.slug || databaseId, `database row ${index}`);
  // Joined relations are subject to their existing public RLS policies.
  const publicBrand = text(row.brands?.name);
  const publicCategory = text(row.categories?.name);
  return {
    id,
    code: text(row.product_code || row.code),
    name: text(row.name || row.product_code || row.code || id),
    // Raw labels are used only to identify hidden rows and suppress matching local fallbacks.
    brand: publicBrand || text(row.brand),
    category: publicCategory || text(row.category),
    line: '',
    thickness: text(row.thickness),
    size_text: text(row.size_text),
    unit: text(row.unit),
    thumbnail: safeImage(row.image_url),
    description: text(row.description),
    specs: {},
    updated_at: validSeoDate(row.updated_at),
    created_at: validSeoDate(row.created_at),
    _active: row.is_active && row.brands?.is_active !== false && row.categories?.is_active !== false && Boolean(publicBrand) && Boolean(publicCategory),
    _exactKeys: [...new Set([row.slug, databaseId].map(text).filter(Boolean))],
    _candidateAliases: [...new Set([databaseId, row.slug, row.product_code || row.code].map(text).filter(Boolean))],
  };
}

function addIndex(map, key, index) {
  if (!key) return;
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(index);
}

function assertUniqueCanonical(products, source) {
  const keys = new Set();
  for (const product of products) {
    if (keys.has(product.id)) throw new Error(`Duplicate canonical product key in ${source}: ${product.id}`);
    keys.add(product.id);
  }
}

function publishProduct(product) {
  const output = Object.fromEntries(Object.entries(product).filter(([key, value]) => !key.startsWith('_') && value !== undefined));
  output.specs = publicSpecs(product.specs);
  const uni = output.category === '데코타일' ? getUniCatalogSpec(output) : null;
  if (uni) {
    // The literal manufacturer SKU controls the packing; fail closed if a later DB
    // geometry correction conflicts with the supplied edition.
    if (output.size_text && normalized(output.size_text.replace(/x/gi,'×')) !== normalized(uni.size) ||
        output.thickness && normalized(output.thickness) !== normalized(uni.thickness)) {
      throw new Error('Uni Deco catalogue geometry mismatch: '+output.code);
    }
    output.line = uni.line;
    output.specs = {...output.specs,size:uni.size,thickness:uni.thickness,packing:uni.packing,area:uni.area};
    const file=String(output.code).toLowerCase().replace(/\s+/g,'')+'.webp';
    // Every one of the 116 same-domain original swatches was byte-verified.
    if (/^https:\/\/raw\.githubusercontent\.com\/sangwonbag\/dongk-site\/[a-f0-9]{40}\/public\/images\/catalog\/uni\//i.test(output.thumbnail||'') && output.thumbnail.endsWith('/'+file))
      output.thumbnail='/images/catalog/uni/'+file;
  }
  return output;
}

/**
 * Exact route identifiers take priority. A brand/category/code match is accepted
 * only when unique on both sides. Different wood lineups may reuse product codes.
 */
export function buildSeoCatalog({ localProducts, databaseRows, filterVisibleProducts = products => products }) {
  if (!Array.isArray(localProducts) || !Array.isArray(databaseRows)) throw new Error('SEO catalog inputs must be arrays.');
  const local = localProducts.map(localProduct);
  const database = databaseRows.map(databaseProduct);
  assertUniqueCanonical(local, 'local sources');
  assertUniqueCanonical(database, 'database');
  const localByExact = new Map();
  const localByIdentity = new Map();
  const databaseByIdentity = new Map();
  local.forEach((product, index) => {
    product._exactKeys.forEach(key => addIndex(localByExact, key, index));
    addIndex(localByIdentity, identity(product), index);
  });
  database.forEach((product, index) => addIndex(databaseByIdentity, identity(product), index));

  // Reserve every exact match before considering weaker code matches. Otherwise
  // an earlier row with a reused code could consume a later row's canonical ID.
  const exactMatches = database.map(product => {
    const matches = new Set(product._exactKeys.flatMap(key => [...(localByExact.get(key) || [])]));
    if (matches.size > 1) throw new Error(`Ambiguous exact local match for ${product.id}; add a reviewed product identity mapping.`);
    return matches;
  });
  const reservedLocal = new Set(exactMatches.flatMap(matches => [...matches]));

  const consumedLocal = new Set();
  const merged = [];
  const hiddenCanonicalKeys = new Set(database.filter(product => !product._active).flatMap(product => product._exactKeys));
  for (const [databaseIndex, product] of database.entries()) {
    const candidates = new Set(exactMatches[databaseIndex]);
    const key = identity(product);
    const localIdentityMatches = localByIdentity.get(key) || new Set();
    const databaseIdentityMatches = databaseByIdentity.get(key) || new Set();
    if (!candidates.size && localIdentityMatches.size === 1 && databaseIdentityMatches.size === 1
      && !reservedLocal.has([...localIdentityMatches][0])) {
      candidates.add([...localIdentityMatches][0]);
    } else if (!product._active && !candidates.size && [...localIdentityMatches].some(index => !reservedLocal.has(index))) {
      throw new Error(`Ambiguous inactive product ${product.id}; resolve its local mapping before publishing SEO.`);
    }
    const matchIndex = candidates.size ? [...candidates][0] : undefined;
    const match = matchIndex === undefined ? null : local[matchIndex];
    // Exact canonical IDs survive routine corrections to names/product codes.
    // A cross-brand/category collision needs an explicit reviewed mapping.
    if (match && ((match.brand && product.brand && normalizedBrand(match.brand) !== normalizedBrand(product.brand))
      || (match.category && product.category && normalized(match.category) !== normalized(product.category)))) {
      throw new Error(`Canonical identifier collision across different products: ${product.id}`);
    }
    if (matchIndex !== undefined) {
      if (consumedLocal.has(matchIndex)) throw new Error(`More than one database product maps to local product ${match.id}.`);
      consumedLocal.add(matchIndex);
    }
    if (!product._active) continue;
    // Database identity and visibility win; local data enriches public catalog details.
    const enriched = {
      ...product,
      line: match?.line || '',
      specs: { ...match?.specs },
      thumbnail: product.thumbnail || match?.thumbnail || '',
      _candidateAliases: [...product._candidateAliases, ...(match?._candidateAliases || [])],
    };
    if (product.size_text) enriched.specs.size = product.size_text;
    if (product.thickness) enriched.specs.thickness = product.thickness;
    merged.push(enriched);
  }
  local.forEach((product, index) => {
    if (!consumedLocal.has(index) && product._active) merged.push(product);
  });
  assertUniqueCanonical(merged, 'merged catalog');

  // Reuse the application's exact customer visibility policy. Apply it after
  // DB tombstones are resolved and before assigning any public route aliases.
  let visible = filterVisibleProducts(merged, false);
  if (!Array.isArray(visible) || visible.some(product => !merged.includes(product))) {
    throw new Error('Runtime product visibility policy must return a subset of the merged catalog.');
  }
  const visibleSet = new Set(visible);
  for (const product of merged) {
    if (!visibleSet.has(product)) {
      hiddenCanonicalKeys.add(product.id);
      product._exactKeys.forEach(key => hiddenCanonicalKeys.add(key));
    }
  }
  assertUniqueCanonical(visible, 'visible catalog');

  // Only these reviewed image-copy IDs are aliases. Never strip SKU suffixes globally.
  for (const { original: id, copy: copySlug } of REVIEWED_PHOTO_COPIES) {
    const original = visible.find(row => row.id === id);
    const copy = visible.find(row => row.id === copySlug);
    if (!original && !copy) continue;
    if (!original) throw new Error('Review SEO redirect target: ' + id);
    if (!copy) continue;
    const clean = value => String(value ?? '').trim().replace(/\s*\(2\)$/, '').trim();
    if (!clean(original.code) || clean(original.code) !== clean(copy.code) ||
        ['brand', 'category', 'size_text', 'thickness', 'unit'].some(key =>
          original[key] && copy[key] && original[key] !== copy[key])) {
      throw new Error('Review SEO product pair: ' + id);
    }
    if (original.name && clean(original.name) === clean(copy.name)) {
      original.name = clean(original.name);
    }
    original._candidateAliases = [...new Set([...original._candidateAliases,
      copy.id, ...copy._candidateAliases])];
    visible = visible.filter(row => row !== copy);
  }

  const canonicalOwners = new Map(visible.map(product => [product.id, product.id]));
  const aliasOwners = new Map();
  for (const product of visible) {
    for (const key of new Set(product._candidateAliases)) {
      if (!isSafeSeoRouteKey(key) || hiddenCanonicalKeys.has(key)) continue;
      if (!aliasOwners.has(key)) aliasOwners.set(key, new Set());
      aliasOwners.get(key).add(product.id);
    }
  }
  return visible.map(product => {
    const output = publishProduct(product);
    output._seoAliases = [...new Set(product._candidateAliases)]
      .filter(key => key !== product.id && isSafeSeoRouteKey(key) && !hiddenCanonicalKeys.has(key)
        && !canonicalOwners.has(key) && aliasOwners.get(key)?.size === 1)
      .sort();
    return output;
  }).sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
}

export function getSeoProductKeys(product) {
  return [requireRouteKey(product.id, 'canonical'), ...(product._seoAliases || []).map(key => requireRouteKey(key, 'alias'))];
}

export async function fetchSeoDatabaseRows({ url, apiKey, fetchImpl = globalThis.fetch, pageSize = 1000, timeoutMs = 30000 }) {
  if (!url || !apiKey) throw new Error('SEO build requires SUPABASE_URL and a publishable/anon key; no silent local fallback is allowed.');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000) throw new Error('SEO database pageSize must be between 1 and 1000.');
  const baseUrl = new URL(url);
  if (baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password) throw new Error('SEO Supabase URL must use HTTPS and contain no credentials.');
  const rows = [];
  const seenIds = new Set();
  let expectedTotal;
  do {
    const endpoint = new URL('/rest/v1/products', baseUrl);
    endpoint.searchParams.set('select', DATABASE_SELECT);
    endpoint.searchParams.set('order', 'id.asc');
    endpoint.searchParams.set('offset', String(rows.length));
    endpoint.searchParams.set('limit', String(pageSize));
    const headers = { apikey: apiKey, Accept: 'application/json', Prefer: 'count=exact' };
    // Legacy anon JWTs need Authorization; modern publishable keys are not JWTs.
    if (apiKey.startsWith('eyJ')) headers.Authorization = `Bearer ${apiKey}`;
    let response;
    try {
      response = await fetchImpl(endpoint, { headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      throw new Error(`SEO product fetch failed (${error?.name || 'network error'}); previous production artifacts must remain in use.`);
    }
    if (!response.ok) throw new Error(`SEO product fetch returned HTTP ${response.status}; refusing a partial catalog.`);
    const range = response.headers.get('content-range') || '';
    const countMatch = range.match(/\/(\d+)$/);
    if (!countMatch) throw new Error('SEO product fetch did not return an exact row count.');
    const total = Number(countMatch[1]);
    if (expectedTotal === undefined) expectedTotal = total;
    if (total !== expectedTotal) throw new Error('Products changed during SEO pagination. Retry the complete build.');
    const chunk = await response.json();
    if (!Array.isArray(chunk)) throw new Error('SEO product fetch returned a non-array payload.');
    if (chunk.length !== Math.min(pageSize, total - rows.length)) throw new Error('SEO product fetch returned a truncated page; refusing a partial catalog.');
    for (const row of chunk) {
      const id = text(row.id);
      if (!id || seenIds.has(id)) throw new Error('Duplicate or missing product ID during SEO pagination. Retry the complete build.');
      seenIds.add(id);
      rows.push(row);
    }
  } while (rows.length < expectedTotal);
  return rows;
}

async function readLocalSources(rootDir) {
  const products = [];
  const sources = [];
  for (const source of SOURCE_MODULES) {
    const filePath = path.join(rootDir, source.file);
    const bytes = await fs.readFile(filePath);
    const hash = digest(bytes);
    const module = await import(`${pathToFileURL(filePath).href}?seo-source=${hash}`);
    if (!Array.isArray(module[source.exported])) throw new Error(`Missing catalog array ${source.exported} in ${source.file}.`);
    products.push(...module[source.exported]);
    sources.push({ path: source.file, sha256: hash, count: module[source.exported].length });
  }
  const visibilityPath = path.join(rootDir, VISIBILITY_MODULE);
  const visibilityHash = digest(await fs.readFile(visibilityPath));
  const visibility = await import(`${pathToFileURL(visibilityPath).href}?seo-source=${visibilityHash}`);
  if (typeof visibility.filterVisibleProducts !== 'function') throw new Error('Runtime filterVisibleProducts export is required for SEO visibility.');
  sources.push({ path: VISIBILITY_MODULE, sha256: visibilityHash, exported: 'filterVisibleProducts' });
  return { products, sources, filterVisibleProducts: visibility.filterVisibleProducts };
}

function sourceCommitFromEnvironment(env) {
  return [env.VERCEL_GIT_COMMIT_SHA, env.GITHUB_SHA].find(value => typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value))?.toLowerCase() || null;
}

function isProductionEnvironment(env) {
  return ['1', 'true'].includes(String(env.CI).toLowerCase()) || ['1', 'true'].includes(String(env.VERCEL).toLowerCase()) || ['production', 'preview'].includes(env.VERCEL_ENV) || env.NODE_ENV === 'production';
}

export async function prepareSeoCatalog(rootDir, { env = process.env, fetchImpl = globalThis.fetch, now = new Date() } = {}) {
  const mode = env.SEO_CATALOG_MODE || 'live';
  if (!['live', 'local', 'fixture'].includes(mode)) throw new Error('SEO_CATALOG_MODE must be live, local, or fixture.');
  if (mode !== 'live' && isProductionEnvironment(env)) throw new Error('Offline SEO catalog modes are only for local audits, never production/preview/CI builds.');
  const local = await readLocalSources(rootDir);
  let databaseRows = [];
  if (mode === 'live') {
    databaseRows = await fetchSeoDatabaseRows({
      url: env.SUPABASE_URL || env.VITE_SUPABASE_URL,
      apiKey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY,
      fetchImpl,
    });
    if (databaseRows.length === 0) throw new Error('The live SEO product query returned zero rows. Check credentials/RLS; refusing silent local-only output.');
  } else if (mode === 'fixture') {
    if (!env.SEO_CATALOG_FIXTURE) throw new Error('SEO_CATALOG_FIXTURE is required for fixture mode.');
    databaseRows = JSON.parse(await fs.readFile(path.resolve(rootDir, env.SEO_CATALOG_FIXTURE), 'utf8'));
    if (!Array.isArray(databaseRows)) throw new Error('SEO fixture must be a JSON array of observed database rows.');
  }
  const products = buildSeoCatalog({ localProducts: local.products, databaseRows, filterVisibleProducts: local.filterVisibleProducts });
  if (!products.length) throw new Error('Refusing to create an empty SEO catalog.');
  const snapshot = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    sourceCommit: sourceCommitFromEnvironment(env),
    mode,
    databaseRowCount: databaseRows.length,
    databaseFingerprint: seoDatabaseFingerprint(databaseRows),
    publicProductCount: products.length,
    sources: local.sources,
    catalogHash: digest(JSON.stringify(products)),
    products,
  };
  const destination = path.join(rootDir, SNAPSHOT_RELATIVE_PATH);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  await fs.rename(temporary, destination);
  return snapshot;
}

export async function loadSeoCatalog(rootDir, { env = process.env } = {}) {
  const file = path.join(rootDir, SNAPSHOT_RELATIVE_PATH);
  let snapshot;
  try { snapshot = JSON.parse(await fs.readFile(file, 'utf8')); }
  catch { throw new Error('Missing/invalid .seo-build/catalog.json. Run scripts/prepareSeoCatalog.mjs first.'); }
  if (snapshot.schemaVersion !== SCHEMA_VERSION || !['live', 'local', 'fixture'].includes(snapshot.mode) || !Array.isArray(snapshot.products)
    || !(snapshot.sourceCommit === null || /^[0-9a-f]{40}$/.test(snapshot.sourceCommit))
    || !/^[a-f0-9]{64}$/.test(snapshot.databaseFingerprint || '')
    || !snapshot.products.length || snapshot.publicProductCount !== snapshot.products.length
    || snapshot.catalogHash !== digest(JSON.stringify(snapshot.products))) {
    throw new Error('SEO catalog snapshot validation failed. Regenerate the complete snapshot.');
  }
  if (snapshot.mode !== 'live' && isProductionEnvironment(env)) {
    throw new Error('Offline SEO snapshots cannot be consumed in production/preview/CI. Prepare a live snapshot for this build.');
  }
  const currentCommit = sourceCommitFromEnvironment(env);
  if (currentCommit && snapshot.sourceCommit !== currentCommit) throw new Error('SEO snapshot belongs to another source commit. Regenerate the catalog for this build.');
  if (!Array.isArray(snapshot.sources) || snapshot.sources.length !== SOURCE_PATHS.length) throw new Error('SEO source manifest validation failed.');
  for (const [index, source] of snapshot.sources.entries()) {
    if (source.path !== SOURCE_PATHS[index] || digest(await fs.readFile(path.join(rootDir, source.path))) !== source.sha256) {
      throw new Error('Local catalog changed after snapshot generation. Regenerate SEO artifacts together.');
    }
  }
  assertUniqueCanonical(snapshot.products, 'snapshot');
  const writtenKeys = new Set();
  for (const product of snapshot.products) {
    for (const key of getSeoProductKeys(product)) {
      if (writtenKeys.has(key)) throw new Error('SEO snapshot contains colliding canonical/alias paths.');
      writtenKeys.add(key);
    }
  }
  console.log(`[SEO Catalog] ${snapshot.mode}: ${snapshot.products.length} public products; sha256=${snapshot.catalogHash}`);
  return snapshot.products;
}
