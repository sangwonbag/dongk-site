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
