export function galleryPath(url) {
  const path = url.split(/[?#]/, 1)[0];
  const storage = path.match(/^https?:\/\/[^/]+\.supabase\.co\/storage\/v1\/(?:object|render\/image)\/public\/materials\/([a-f0-9]{32}\.\w+)$/i);
  if (storage) return storage[1];
  try { return decodeURIComponent(path).normalize('NFC'); }
  catch { return path; }
}

// Only merge within one product. Keep the first working URL in display order.
export function uniqueGallery(images, identities) {
  const seen = new Set();
  return images.filter(url => {
    const path = galleryPath(url);
    const key = identities[path] ?? path;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
