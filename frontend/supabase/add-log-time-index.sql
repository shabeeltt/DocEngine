-- run once in the supabase sql editor on an existing project.
-- makes the per minute request count (the shared rate limit) and the logs page fast as logs grow.
create index if not exists generation_logs_user_time on public.generation_logs (user_id, created_at desc);
