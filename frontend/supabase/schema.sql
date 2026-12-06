-- docengine core supabase schema

-- 1. templates table
create table if not exists public.templates (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade not null,
    name text not null,
    description text default '',
    page_size text default 'A4',
    orientation text default 'portrait',
    schema_json jsonb not null default '{"sections": []}'::jsonb,
    sample_data jsonb default '{}'::jsonb,
    created_at timestamptz default now() not null,
    updated_at timestamptz default now() not null
);

-- enable row level security for templates
alter table public.templates enable row level security;

-- template policies
create policy "users can view their own templates"
    on public.templates for select
    using (auth.uid() = user_id);

create policy "users can insert their own templates"
    on public.templates for insert
    with check (auth.uid() = user_id);

create policy "users can update their own templates"
    on public.templates for update
    using (auth.uid() = user_id);

create policy "users can delete their own templates"
    on public.templates for delete
    using (auth.uid() = user_id);

-- 2. api_keys table
create table if not exists public.api_keys (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade not null,
    name text not null,
    key_prefix text not null,
    key_hash text not null,
    created_at timestamptz default now() not null,
    last_used_at timestamptz
);

alter table public.api_keys enable row level security;

create policy "users can view their own api keys"
    on public.api_keys for select
    using (auth.uid() = user_id);

create policy "users can insert their own api keys"
    on public.api_keys for insert
    with check (auth.uid() = user_id);

create policy "users can update their own api keys"
    on public.api_keys for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "users can delete their own api keys"
    on public.api_keys for delete
    using (auth.uid() = user_id);

-- 3. generation_logs table
create table if not exists public.generation_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade not null,
    template_id uuid references public.templates(id) on delete set null,
    source text not null check (source in ('api', 'excel_batch', 'preview')),
    status text not null check (status in ('success', 'failed')),
    duration_ms integer,
    error_message text,
    created_at timestamptz default now() not null
);

alter table public.generation_logs enable row level security;

create policy "users can view their own generation logs"
    on public.generation_logs for select
    using (auth.uid() = user_id);

-- no insert policy: only the server (service role key) writes generation logs

-- fast per user, newest first lookups: the shared rate limit and the logs page
create index if not exists generation_logs_user_time on public.generation_logs (user_id, created_at desc);
