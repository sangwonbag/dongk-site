import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { analyzeCatalogZip, isSafeZipEntryPath } from '../src/utils/catalogZipParser.js';

const ZIP_PATH = process.argv[2] || 'C:\\Users\\psw71\\Downloads\\fineo_ALL.zip';
const PUBLIC_REL_BASE = '/images/catalogs/yuseong-fineo-unique';
const PUBLIC_OUT_DIR = path.resolve(process.cwd(), 'public', 'images', 'catalogs', 'yuseong-fineo-unique');
const GENERATED_MODULE_PATH = path.resolve(process.cwd(), 'src', 'data', 'fineoUniqueMaterials.generated.js');

async function extractEntry(zip, entryPath, outRoot) {
  if (!entryPath) return null;
  if (!isSafeZipEntryPath(entryPath)) {
    throw new Error(`Unsafe ZIP entry blocked: ${entryPath}`);
  }
  const normalized = entryPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const entry = zip.file(normalized);
  if (!entry) return null;

  const targetPath = path.resolve(outRoot, normalized);
  if (!targetPath.startsWith(path.resolve(outRoot))) {
    throw new Error(`Path traversal blocked: ${entryPath}`);
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const buf = await entry.async('nodebuffer');
  await fs.writeFile(targetPath, buf);
  return `${PUBLIC_REL_BASE}/${normalized}`;
}

async function main() {
  console.log(`[ingestFineoCatalog] Reading ZIP: ${ZIP_PATH}`);
  const zipBuffer = await fs.readFile(ZIP_PATH);
  const analysis = await analyzeCatalogZip(zipBuffer);

  console.log(
    `[ingestFineoCatalog] Parsed: category=${analysis.category}, brand=${analysis.brand}, series=${analysis.series}, total=${analysis.total_items}, thumbnails=${analysis.matched_thumbnails}, details=${analysis.matched_details}`
  );

  const zip = await JSZip.loadAsync(zipBuffer);
  const extractedCache = new Map();

  async function ensureExtracted(entryPath) {
    if (!entryPath) return null;
    if (extractedCache.has(entryPath)) return extractedCache.get(entryPath);
    const url = await extractEntry(zip, entryPath, PUBLIC_OUT_DIR);
    extractedCache.set(entryPath, url);
    return url;
  }

  // Extract samplebook assets
  let samplebookCoverUrl = null;
  let samplebookPdfUrl = null;
  if (analysis.samplebook?.cover_entry) {
    samplebookCoverUrl = await ensureExtracted(analysis.samplebook.cover_entry);
  }
  if (analysis.samplebook?.pdf_entry) {
    samplebookPdfUrl = await ensureExtracted(analysis.samplebook.pdf_entry);
  }

  const generatedProducts = [];

  for (const p of analysis.products) {
    const thumbUrl = await ensureExtracted(p.thumbnail_entry);
    const detailUrls = [];
    for (const d of p.detail_entries || []) {
      const u = await ensureExtracted(d);
      if (u && !detailUrls.includes(u)) detailUrls.push(u);
    }

    const descriptionUrls = [];
    for (const d of p.description_entries || []) {
      const u = await ensureExtracted(d);
      if (u && !descriptionUrls.includes(u)) descriptionUrls.push(u);
    }

    const cautionUrls = [];
    for (const c of p.caution_entries || []) {
      const u = await ensureExtracted(c);
      if (u && !cautionUrls.includes(u)) cautionUrls.push(u);
    }

    const primaryImage = thumbUrl || detailUrls[0] || '/images/no-image.svg';
    const galleryImages = [primaryImage, ...detailUrls].filter(Boolean);
    const uniqueGallery = [...new Set(galleryImages)];

    const specMap = p.specs || {};
    const sizeSpec = specMap.size || '';
    const thicknessSpec = specMap.thickness || '';
    const packingSpec = specMap.packing || '';
    const sizeText = [thicknessSpec, sizeSpec, packingSpec].filter(Boolean).join(' · ') || '데코타일';

    const asciiSlug = `yuseong-fineo-unique-${String(p.code).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    generatedProducts.push({
      id: asciiSlug,
      slug: asciiSlug,
      category: p.category || '데코타일',
      brand: p.brand || '유성',
      line: p.series || '피네오 유니크타일',
      subLine: p.collection || '',
      pattern: p.collection || '',
      name: p.name || `${p.series} ${p.code}`,
      product_name: p.name || `${p.series} ${p.code}`,
      code: p.code,
      product_code: p.code,
      thumbnail: primaryImage,
      image: primaryImage,
      image_url: primaryImage,
      images: uniqueGallery,
      detailImages: detailUrls,
      descriptionImages: descriptionUrls,
      cautionImages: cautionUrls,
      price: 0,
      price_status: 'inquiry',
      thickness: thicknessSpec,
      size_text: sizeText,
      unit: '박스',
      isNew: true,
      specs: {
        division: p.collection || p.series || '피네오 유니크타일',
        thickness: thicknessSpec || '상세 스펙 참고',
        size: sizeSpec || '상세 스펙 참고',
        packing: packingSpec || '상세 스펙 참고',
        surface: specMap.surface || 'UV 코팅',
        usage: '상업공간, 사무실, 주거공간 등 실내 바닥',
        adhesive: '데코타일 전용 본드',
        orderingMethod: '박스 단위 주문',
      },
      description: `${p.brand} ${p.series}${p.collection ? ` (${p.collection})` : ''} ${p.code} 데코타일입니다.`,
      samplebook_pdf: samplebookPdfUrl,
      samplebook_cover: samplebookCoverUrl,
      catalog_source: 'fineo_ALL.zip',
    });
  }

  const fileContent = `// Auto-generated by scripts/ingestFineoCatalog.mjs from fineo_ALL.zip
// Category: 데코타일 | Brand: 유성 | Series: 피네오 유니크타일 | Count: ${generatedProducts.length}
// Unconfirmed prices strictly set to 0 (가격문의)

export const FINEO_UNIQUE_SAMPLEBOOK = ${JSON.stringify(
    {
      id: 'yuseong-fineo-unique',
      title: '유성 피네오 유니크타일',
      brand: '유성',
      category: '데코타일',
      cover: samplebookCoverUrl,
      pdf: samplebookPdfUrl,
      catalogUrl: samplebookPdfUrl,
      catalogType: 'pdf',
      catalogProvider: '유성씨앤에프',
      catalogStatus: 'verified',
      verifiedAt: '2026-12-01',
      unverifiedReason: null,
      description: '유성 피네오 유니크타일 데코타일 공식 카탈로그 (82종)',
    },
    null,
    2
  )};

export const fineoUniqueMaterials = ${JSON.stringify(generatedProducts, null, 2)};
`;

  await fs.writeFile(GENERATED_MODULE_PATH, fileContent, 'utf8');
  console.log(`[ingestFineoCatalog] Extracted ${extractedCache.size} files to ${PUBLIC_OUT_DIR}`);
  console.log(`[ingestFineoCatalog] Generated ${generatedProducts.length} products in ${GENERATED_MODULE_PATH}`);
  console.log(`[ingestFineoCatalog] Samplebook cover: ${samplebookCoverUrl}`);
  console.log(`[ingestFineoCatalog] Samplebook PDF: ${samplebookPdfUrl}`);
}

main().catch((err) => {
  console.error('[ingestFineoCatalog] Failed:', err);
  process.exit(1);
});
