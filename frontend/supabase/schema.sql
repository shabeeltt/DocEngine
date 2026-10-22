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

-- security definer function to securely validate api keys from serverless routes without cookies
create or replace function public.validate_api_key(p_key_hash text)
returns table (id uuid, user_id uuid)
language plpgsql
security definer
set search_path = public
as $$
begin
    update public.api_keys
    set last_used_at = now()
    where key_hash = p_key_hash;

    return query
    select ak.id, ak.user_id
    from public.api_keys ak
    where ak.key_hash = p_key_hash;
end;
$$;

-- security definer function to fetch template for authenticated api key requests without cookies
create or replace function public.get_template_for_api_user(p_template_id uuid, p_user_id uuid)
returns setof public.templates
language plpgsql
security definer
set search_path = public
as $$
begin
    return query
    select *
    from public.templates
    where id = p_template_id and user_id = p_user_id;
end;
$$;

-- 3. generation_logs table
create table if not exists public.generation_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade not null,
    template_id uuid references public.templates(id) on delete set null,
    source text not null check (source in ('api', 'excel_batch', 'preview')),
    status text not null check (status in ('success', 'failed')),
    duration_ms integer,
    created_at timestamptz default now() not null
);

alter table public.generation_logs enable row level security;

create policy "users can view their own generation logs"
    on public.generation_logs for select
    using (auth.uid() = user_id);

create policy "users can insert generation logs"
    on public.generation_logs for insert
    with check (auth.uid() = user_id);
