-- Allow authenticated users to invoke the narrowly scoped admin-check helper.
-- The private schema remains unexposed through the Supabase Data API.
revoke usage on schema private from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_active_admin() to authenticated;
