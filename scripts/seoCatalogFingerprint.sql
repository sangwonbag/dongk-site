-- Read-only fingerprint of the exact anonymous public projections used by the
-- SEO build. No customer rows, prices, writes or privileged table contents.
set local role anon;
with product_payload as (
 select p.id,(select string_agg(coalesce(encode(convert_to(v,'UTF8'),'hex'),'~'),':' order by n)
 from unnest(array[
 p.id::text,p.slug,p.name,p.product_code,p.code,p.brand,p.category,p.brand_id::text,p.category_id::text,p.thickness,p.size_text,p.unit,p.image_url,p.description,p.is_active::text,
 to_char(p.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),to_char(p.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),b.id::text,b.name,b.is_active::text,c.id::text,c.name,c.is_active::text
 ]) with ordinality f(v,n)) as line
 from public.products p left join public.brands b on b.id=p.brand_id left join public.categories c on c.id=p.category_id
), case_payload as (
 select c.id,(select string_agg(encode(convert_to(coalesce(btrim(v),''),'UTF8'),'hex'),':' order by n)
 from unnest(array[
 c.id::text,c.title,c.location,c.category,c.material_summary,c.product_id::text,c.main_image_url,c.description,c.constructed_at::text,p.slug,p.product_code,
 (select coalesce(string_agg(encode(convert_to(btrim(img),'UTF8'),'hex'),',' order by ord),'') from unnest(c.image_urls) with ordinality f(img,ord) where btrim(img)<>'')
 ]) with ordinality f(v,n)) as line
 from public.construction_cases c left join public.products p on p.id=c.product_id
 where c.is_active=true and c.is_published=true and btrim(c.title)<>'' and c.id is not null
)
select current_user as role,
 (select count(*) from product_payload) as "databaseRowCount",
 (select encode(sha256(convert_to(coalesce(string_agg(line,E'\n' order by id),''),'UTF8')),'hex') from product_payload) as "databaseFingerprint",
 (select count(*) from case_payload) as "publishedCaseCount",
 (select encode(sha256(convert_to(coalesce(string_agg(line,E'\n' order by id),''),'UTF8')),'hex') from case_payload) as "publicCaseFingerprint";
