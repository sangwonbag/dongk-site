-- Retired. This project uses versioned DB migrations and Supabase Auth.
-- Do not recreate the live profiles table or provision passwords from source files.
-- Running this legacy entry point only reports whether RLS is active.
select relrowsecurity as profile_rls_enabled
from pg_catalog.pg_class
where oid = to_regclass('public.profiles');
