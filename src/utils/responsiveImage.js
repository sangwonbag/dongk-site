// Keep this small: image cards must not load the full legacy image manifest.
// These widths and qualities are also allow-listed in vercel.json.
export const IMAGE_WIDTHS = [96, 192, 256, 384, 640, 828, 1200, 1600];
export const IMAGE_QUALITIES = [85, 90];
const SITE_HOSTS = new Set(['dkfloor.co.kr', 'www.dkfloor.co.kr']);
const STORAGE_HOST = 'ymoshkaiwvnmhhcglpjj.supabase.co';
const RASTER = /\.(?:jpe?g|png|webp|avif)$/i;
const LOCAL_PATH = /^\/(?:images|samplebook-assets|assets)\//;

// Only published raster assets use the shared image cache. Signed/private URLs,
// SVGs, animated GIFs and unrelated hosts keep their existing delivery path.
export function optimizableImageSource(source) {
  if (typeof source !== 'string' || !source || source !== source.trim() ||
      /[\u0000-\u001f\\]/.test(source) || source.startsWith('//')) return null;
  let url;
  try { url = new URL(source, 'https://dkfloor.co.kr'); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      url.search || url.hash || !RASTER.test(url.pathname) || /%(?:2f|5c|0[0-9a-f])/i.test(url.pathname)) return null;
  if (SITE_HOSTS.has(url.hostname) && LOCAL_PATH.test(url.pathname) &&
      (source.startsWith('/') || source.startsWith('https://'))) return url.pathname;
  if (url.hostname === STORAGE_HOST && /^\/storage\/v1\/object\/public\/materials\//.test(url.pathname)) return url.href;
  if (url.hostname === 'raw.githubusercontent.com' &&
      /^\/sangwonbag\/dongk-site\/[a-f0-9]{40}\/public\/images\//.test(url.pathname)) return url.href;
  return null;
}

export function getResponsiveImageProps(source, {
  widths = [256, 384, 640, 828],
  sizes = '100vw',
  quality = 85,
  enabled = import.meta.env?.PROD === true,
} = {}) {
  const canonical = enabled ? optimizableImageSource(source) : null;
  if (!canonical) return { src: source };
  const selected = [...new Set(widths)].filter(w => IMAGE_WIDTHS.includes(w)).sort((a, b) => a - b);
  if (!selected.length) return { src: source };
  const q = IMAGE_QUALITIES.includes(quality) ? quality : 85;
  const urlFor = width => `/_vercel/image?url=${encodeURIComponent(canonical)}&w=${width}&q=${q}`;
  return {
    src: urlFor(selected.find(w => w >= 640) || selected.at(-1)),
    srcSet: selected.map(w => `${urlFor(w)} ${w}w`).join(', '),
    sizes,
  };
}
