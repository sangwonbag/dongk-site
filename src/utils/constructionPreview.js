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
        .select('main_image_url')
        .eq('product_id', productId)
        .eq('is_published', true)
        .not('main_image_url', 'is', null)
        .limit(1);
    // Do not cache transient failures as missing photos.
    return error ? undefined : data?.[0]?.main_image_url || null;
}
