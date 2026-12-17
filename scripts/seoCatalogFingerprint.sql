-- Anonymous read-only catalog comparison; mirrors seoCatalogFingerprint.mjs.
-- Run in one transaction so SET LOCAL does not persist.
set local role anon;
select count(*)::integer as "databaseRowCount",
       md5(coalesce(string_agg(concat_ws(':',
         coalesce(encode(convert_to(p.id::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.slug::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.name::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.product_code::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.code::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.brand::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.category::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.brand_id::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.category_id::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.thickness::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.size_text::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.unit::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.image_url::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.description::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(p.is_active::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(floor(extract(epoch from p.created_at)*1000)::bigint::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(floor(extract(epoch from p.updated_at)*1000)::bigint::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(b.id::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(b.name::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(b.is_active::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(c.id::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(c.name::text, 'UTF8'), 'hex'), '-'),
         coalesce(encode(convert_to(c.is_active::text, 'UTF8'), 'hex'), '-')
       ), chr(10) order by p.id), '')) as "databaseFingerprint"
from public.products p
left join public.brands b on b.id = p.brand_id
left join public.categories c on c.id = p.category_id;
