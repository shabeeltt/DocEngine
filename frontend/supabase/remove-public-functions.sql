-- run once on an existing database created from the old schema.sql.
-- removes the security definer functions (callable by anyone with the anon key)
-- and the client insert policy on generation_logs.

drop function if exists public.validate_api_key(text);
drop function if exists public.get_template_for_api_user(uuid, uuid);

drop policy if exists "users can insert generation logs" on public.generation_logs;
