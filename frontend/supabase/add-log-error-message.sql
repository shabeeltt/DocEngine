-- run once in the supabase sql editor on an existing project.
-- stores why a pdf failed, shown in the console logs.
alter table public.generation_logs add column if not exists error_message text;
