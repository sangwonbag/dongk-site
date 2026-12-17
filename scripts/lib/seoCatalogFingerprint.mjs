import { createHash } from 'node:crypto';

// Mirrors scripts/seoCatalogFingerprint.sql. This is a change detector, not an
// authentication mechanism. Only values already readable by the anonymous
// product API are covered; never include prices or service-role data.
export function databaseFingerprint(rows) {
  const fields = ['id','slug','name','product_code','code','brand','category',
    'brand_id','category_id','thickness','size_text','unit','image_url',
    'description','is_active','created_at','updated_at'];
  const encode = value => value == null ? '-' : Buffer.from(String(value), 'utf8').toString('hex');
  const date = value => value == null ? null : new Date(value).getTime();
  const ordered = [...rows].sort((a,b) => BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0);
  const lines = ordered.map(row => [
    ...fields.map(key => key.endsWith('_at') ? date(row[key]) : row[key]),
    row.brands?.id, row.brands?.name, row.brands?.is_active,
    row.categories?.id, row.categories?.name, row.categories?.is_active,
  ].map(encode).join(':'));
  return createHash('md5').update(lines.join('\n'), 'utf8').digest('hex');
}
