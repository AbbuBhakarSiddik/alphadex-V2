-- ==============================================================================
-- ALPHADEX V2 LIVE & DEFINITIVE SCHEMA DUMP
-- Environment: Supabase Project bluhvwsfpomsnvwgliir (AlphaDex)
-- Date: 2026-11-07
-- Database Engines: PostgreSQL 15+ / PostgREST 12+
-- Tables Audited: 11 Live Public Tables + 2 Storage Buckets + Realtime Publication
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTENSIONS
-- ------------------------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ------------------------------------------------------------------------------
-- 2. PUBLIC TABLES & CONSTRAINTS
-- ------------------------------------------------------------------------------

-- Table 1: profiles
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text not null,
    display_name text,
    avatar_url text,
    role text not null default 'user' check (role in ('user', 'admin')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Table 2: interests
create table if not exists public.interests (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    topic text not null,
    created_at timestamptz not null default now(),
    unique(user_id, topic)
);

-- Table 3: followed_channels
create table if not exists public.followed_channels (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    channel_id text not null,
    channel_name text not null,
    thumbnail_url text,
    priority int not null default 1,
    created_at timestamptz not null default now(),
    unique(user_id, channel_id)
);

-- Table 4: content_items
create table if not exists public.content_items (
    id uuid primary key default gen_random_uuid(),
    source text not null check (source in ('youtube', 'news')),
    external_id text not null unique,
    title text not null,
    description text,
    thumbnail_url text,
    channel_id text,
    published_at timestamptz,
    search_vector tsvector generated always as (
        to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
    ) stored,
    created_at timestamptz not null default now()
);

-- Table 5: user_actions
create table if not exists public.user_actions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    content_item_id uuid not null references public.content_items(id) on delete cascade,
    action_type text not null check (action_type in ('view', 'like', 'skip', 'save')),
    created_at timestamptz not null default now()
);

-- Table 6: feed_cache
create table if not exists public.feed_cache (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null unique references public.profiles(id) on delete cascade,
    payload jsonb not null,
    generated_at timestamptz not null default now()
);

-- Table 7: chat_history (Legacy AI Tutor Chat)
create table if not exists public.chat_history (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    role text not null check (role in ('user', 'assistant')),
    content text not null,
    created_at timestamptz not null default now()
);

-- Table 8: chat_rooms
create table if not exists public.chat_rooms (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    description text,
    created_at timestamptz not null default now()
);

-- Table 9: chat_messages (Global & Room Peer Chat)
create table if not exists public.chat_messages (
    id uuid primary key default gen_random_uuid(),
    room_id uuid not null references public.chat_rooms(id) on delete cascade,
    sender_id uuid not null references public.profiles(id) on delete cascade,
    content text,
    attachment_url text,
    attachment_type text check (attachment_type in ('image', 'pdf')),
    status text not null default 'visible' check (status in ('visible', 'hidden', 'quarantine')),
    moderation_reason text,
    created_at timestamptz not null default now()
);

-- Table 10: user_files (Cloudflare R2 Object Metadata)
create table if not exists public.user_files (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    r2_key text not null unique,
    file_name text not null,
    file_size_bytes bigint not null check (file_size_bytes >= 0),
    file_type text not null,
    status text not null default 'confirmed' check (status in ('pending', 'confirmed')),
    expires_at timestamptz,
    created_at timestamptz not null default now()
);

-- Table 11: study_schedule_items (Personalized AI Study Timetable)
create table if not exists public.study_schedule_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    title text not null,
    topic text not null,
    scheduled_date date not null,
    duration_minutes int not null check (duration_minutes >= 20 and duration_minutes <= 90),
    completed boolean not null default false,
    source text not null default 'ai',
    created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 3. INDEXES
-- ------------------------------------------------------------------------------
create index if not exists idx_interests_user on public.interests(user_id);
create index if not exists idx_followed_channels_user on public.followed_channels(user_id);
create index if not exists idx_content_items_search on public.content_items using gin(search_vector);
create index if not exists idx_content_items_published on public.content_items(published_at desc);
create index if not exists idx_user_actions_user on public.user_actions(user_id);
create index if not exists idx_chat_messages_room on public.chat_messages(room_id, created_at desc);
create index if not exists idx_user_files_user on public.user_files(user_id);
create index if not exists idx_study_schedule_user_date on public.study_schedule_items(user_id, scheduled_date);

-- ------------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------

-- Enable RLS across ALL 11 tables
alter table public.profiles enable row level security;
alter table public.interests enable row level security;
alter table public.followed_channels enable row level security;
alter table public.content_items enable row level security;
alter table public.user_actions enable row level security;
alter table public.feed_cache enable row level security;
alter table public.chat_history enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.chat_messages enable row level security;
alter table public.user_files enable row level security;
alter table public.study_schedule_items enable row level security;

-- profiles
create policy "Users can view their own profile" on public.profiles
    for select using (auth.uid() = id);

create policy "Users can update their own profile" on public.profiles
    for update using (auth.uid() = id);

-- interests
create policy "Users can manage their interests" on public.interests
    for all using (auth.uid() = user_id);

-- followed_channels
create policy "Users can manage followed channels" on public.followed_channels
    for all using (auth.uid() = user_id);

-- content_items (Publicly readable by authenticated learners)
create policy "Authenticated users can read content items" on public.content_items
    for select using (auth.role() = 'authenticated');

-- user_actions
create policy "Users can manage their actions" on public.user_actions
    for all using (auth.uid() = user_id);

-- feed_cache (User can read cache; writes handled via Edge Function service role)
create policy "Users can read their own feed cache" on public.feed_cache
    for select using (auth.uid() = user_id);

-- chat_history
create policy "Users can manage their own chat history" on public.chat_history
    for all using (auth.uid() = user_id);

-- chat_rooms
create policy "Authenticated users can read chat rooms" on public.chat_rooms
    for select using (auth.role() = 'authenticated');

-- chat_messages (SELECT only for authenticated users; NO client INSERT/UPDATE/DELETE)
create policy "Authenticated users can read visible chat messages" on public.chat_messages
    for select using (auth.role() = 'authenticated' and status = 'visible');

-- user_files (Scoped strictly to owning user)
create policy "Users can manage their own files" on public.user_files
    for all using (auth.uid() = user_id);

-- study_schedule_items (Scoped strictly to owning user)
create policy "Users can manage their own schedule items" on public.study_schedule_items
    for all using (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 5. REALTIME CDC PUBLICATION MEMBERSHIP
-- ------------------------------------------------------------------------------
-- Ensure chat_messages is included in supabase_realtime publication for client subscriptions
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end;
$$;

-- ------------------------------------------------------------------------------
-- 6. STORAGE BUCKETS & POLICIES
-- ------------------------------------------------------------------------------
-- Storage Buckets: Both are PRIVATE (non-public)
insert into storage.buckets (id, name, public)
values
  ('chat-pending', 'chat-pending', false),
  ('chat-attachments', 'chat-attachments', false)
on conflict (id) do nothing;

alter table storage.objects enable row level security;

-- Policy: chat-pending client upload quarantine
create policy "Authenticated users can upload to chat-pending"
  on storage.objects for insert
  with check (
    bucket_id = 'chat-pending'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Policy: chat-pending service role management
create policy "Service role manages chat-pending"
  on storage.objects for all
  using (
    bucket_id = 'chat-pending'
    and auth.role() = 'service_role'
  );

-- Policy: chat-attachments authenticated read via signed URLs
create policy "Authenticated users can view chat-attachments"
  on storage.objects for select
  using (
    bucket_id = 'chat-attachments'
    and auth.role() = 'authenticated'
  );

-- Policy: chat-attachments service role management
create policy "Service role manages chat-attachments"
  on storage.objects for all
  using (
    bucket_id = 'chat-attachments'
    and auth.role() = 'service_role'
  );

