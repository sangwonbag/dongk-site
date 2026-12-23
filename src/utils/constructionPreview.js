// Database product IDs are supplied separately from the public product route.
const MAX_PRODUCT_ID = 9223372036854775807n;

export function getConstructionPreviewProductId(material) {
    const id = material?.product_id;
    if (typeof id !== 'string' &&
        !(typeof id === 'number' && Number.isSafeInteger(id)) &&
        typeof id !== 'bigint') return null;

    const key = String(id);
    if (!/^[1-9][0-9]{0,18}$/.test(key) || BigInt(key) > MAX_PRODUCT_ID) return null;
    return key;
}

// A local catalog fallback can still represent a Supabase product. Only an
// exact, unique, active slug match supplies its DB foreign key.
export function getConstructionPreviewSlug(material) {
    const slug = material?.id;
    return typeof slug === 'string' &&
        /^[\p{L}\p{N}_-]{1,250}$/u.test(slug) &&
        !/^\d+$/.test(slug) ? slug : null;
}

export async function resolveConstructionPreviewProductId(supabase, slug) {
    const { data, error } = await supabase
        .from('products')
        .select('id')
        .eq('slug', slug)
        .eq('is_active', true)
        .limit(2);
    if (error) return undefined;
    return Array.isArray(data) && data.length === 1
        ? getConstructionPreviewProductId({ product_id: data[0].id })
        : null;
}

export async function fetchConstructionPreview(supabase, productId) {
    const { data, error } = await supabase
        .from('construction_cases')
        .select('id, main_image_url, image_urls, material_summary, products:product_id(product_code)')
        .eq('product_id', productId)
        .eq('is_published', true)
        .eq('is_active', true)
        .not('main_image_url', 'is', null)
        .limit(1);
    // Do not cache transient failures as missing photos.
    if (error) return undefined;
    const item = data?.[0];
    return item ? getMaterialCasePhotos(item, item.products?.product_code)[0] || null : null;
}


const reviewedPhotos = {
  "21": {
    "ab6711": [
      "KakaoTalk_20261114_091240049.jpg"
    ],
    "ab6740": [
      "KakaoTalk_20261114_091240049_01.jpg",
      "KakaoTalk_20261114_091240049_02.jpg",
      "KakaoTalk_20261114_091240049_03.jpg",
      "KakaoTalk_20261114_091240049_04.jpg"
    ]
  },
  "25": {
    "ds608": [
      "KakaoTalk_20261114_092027423_01.jpg",
      "KakaoTalk_20261114_092027423_04.jpg",
      "KakaoTalk_20261114_092027423_05.jpg"
    ],
    "ds615": [
      "KakaoTalk_20261114_092027423.jpg",
      "KakaoTalk_20261114_092027423_02.jpg",
      "KakaoTalk_20261114_092027423_03.jpg"
    ]
  },
  "33": {
    "ts5546p": [
      "KakaoTalk_20261116_134957320_02.jpg",
      "KakaoTalk_20261116_134957320_03.jpg"
    ],
    "ts5548p": [
      "KakaoTalk_20261116_134957320.jpg",
      "KakaoTalk_20261116_134957320_01.jpg"
    ]
  },
  "56": {
    "ts5531m": [
      "KakaoTalk_20261116_142414024_02.jpg",
      "KakaoTalk_20261116_142414024_03.jpg"
    ],
    "ts5543p": ["KakaoTalk_20261116_142414024.jpg"],
    "ts5544p": []
  },
  "62": {
    "dot8220": [],
    "dt773": [],
    "dw5301": ["KakaoTalk_20261116_143436806_02.jpg"]
  },
  "66": {
    "ptt6952": [],
    "ptt6950": []
  }
};

export function getCasePhotos(item) {
  const urls = [item.main_image_url, ...(Array.isArray(item.image_urls) ? item.image_urls : [])];
  return [...new Set(urls.filter((value) => typeof value === 'string' && value.trim()))];
}

// Explicitly SKU-labelled photos show the relevant material first on its detail page.
export function getMaterialCasePhotos(item, materialCode) {
  const all = getCasePhotos(item);
  const code = String(materialCode || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // Keep the original case gallery intact. Match filenames even after reordering.
  const review = reviewedPhotos[item.id];
  if (review) {
    return (review[code] || []).map(name => all.find(url => url.endsWith('/' + name))).filter(Boolean);
  }
  if (!code) return [];
  const labelled = all.filter(url => /\/images\/case-media\/[^/]+\/[a-z0-9]+-\d+\.webp$/i.test(url));
  if (labelled.length) {
    return labelled.filter(url => url.split('/').pop().toLowerCase().split('-')[0] === code);
  }
  // A multi-material case without a reviewed mapping must never promote
  // the same arbitrary cover as each product's installation photo.
  if (String(item.material_summary || '').split(/,(?!\d{3}(?:\D|$))/).length > 1) return [];
  return all;
}
