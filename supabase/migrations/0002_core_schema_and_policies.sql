-- 0002_core_schema_and_policies.sql
-- Missing Core Tables, Zero-Trust RLS Policies, Realtime CDC, and Storage Configuration

-- ============================================================
-- 1. CHAT ROOMS & MESSAGES
-- ============================================================
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

alter table public.chat_rooms enable row level security;

-- Client: SELECT only for authenticated users. NO client INSERT, UPDATE, or DELETE policies.
create policy "Authenticated users can read chat rooms"
  on public.chat_rooms for select
  using (auth.role() = 'authenticated');

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.chat_rooms(id) on delete cascade not null,
  sender_id uuid references public.profiles(id) on delete cascade not null,
  content text,
  attachment_url text,
  attachment_type text check (attachment_type in ('image', 'pdf')),
  status text not null default 'visible' check (status in ('visible', 'hidden', 'quarantine')),
  moderation_reason text,
  created_at timestamptz not null default now()
);

alter table public.chat_messages enable row level security;

-- Client: SELECT only for visible messages. NO client INSERT, UPDATE, or DELETE policies.
create policy "Authenticated users can read visible chat messages"
  on public.chat_messages for select
  using (auth.role() = 'authenticated' and status = 'visible');

-- Enable Realtime CDC publication for chat_messages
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

-- ============================================================
-- 2. USER FILES (Cloudflare R2 Metadata)
-- ============================================================
create table if not exists public.user_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  r2_key text not null unique,
  file_name text not null,
  file_size_bytes bigint not null check (file_size_bytes >= 0),
  file_type text not null,
  status text not null default 'confirmed' check (status in ('pending', 'confirmed')),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.user_files enable row level security;

create policy "Users can manage their own files"
  on public.user_files for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- 3. STUDY SCHEDULE ITEMS
-- ============================================================
create table if not exists public.study_schedule_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  topic text not null,
  scheduled_date date not null,
  duration_minutes int not null check (duration_minutes >= 20 and duration_minutes <= 90),
  completed boolean not null default false,
  source text not null default 'ai',
  created_at timestamptz not null default now()
);

alter table public.study_schedule_items enable row level security;

create policy "Users can manage their own schedule items"
  on public.study_schedule_items for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- 4. STORAGE BUCKET CONFIGURATION & RLS POLICIES
-- ============================================================
insert into storage.buckets (id, name, public)
values
  ('chat-pending', 'chat-pending', false),
  ('chat-attachments', 'chat-attachments', false)
on conflict (id) do nothing;

alter table storage.objects enable row level security;

create policy "Authenticated users can upload to chat-pending"
  on storage.objects for insert
  with check (
    bucket_id = 'chat-pending'
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Service role manages chat-pending"
  on storage.objects for all
  using (
    bucket_id = 'chat-pending'
    and auth.role() = 'service_role'
  );

create policy "Authenticated users can view chat-attachments"
  on storage.objects for select
  using (
    bucket_id = 'chat-attachments'
    and auth.role() = 'authenticated'
  );

create policy "Service role manages chat-attachments"
  on storage.objects for all
  using (
    bucket_id = 'chat-attachments'
    and auth.role() = 'service_role'
  );
