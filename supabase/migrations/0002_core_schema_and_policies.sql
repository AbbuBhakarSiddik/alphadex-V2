-- 0002_core_schema_and_policies.sql
-- Missing Core Tables, Idempotent Live Reconciliation, RLS Policies, Realtime CDC, and Storage Configuration
-- Safe on BOTH a fresh database (after 0001) AND the existing live database (bluhvwsfpomsnvwgliir).
-- Must run BEFORE 0004_atomic_quota_reservation.sql so user_files.status and user_files.expires_at exist.

-- ============================================================
-- 1. CHAT ROOMS & MESSAGES
-- ============================================================
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  is_global boolean not null default true,
  created_at timestamptz not null default now()
);

-- Reconcile existing live chat_rooms without dropping columns or losing data
alter table public.chat_rooms add column if not exists description text;
alter table public.chat_rooms add column if not exists is_global boolean not null default true;

alter table public.chat_rooms enable row level security;

-- Client: SELECT only for authenticated users. NO client INSERT, UPDATE, or DELETE policies.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_rooms'
      and policyname in ('Authenticated users can read chat rooms', 'Authenticated users can view rooms')
  ) then
    create policy "Authenticated users can read chat rooms"
      on public.chat_rooms for select
      using (auth.role() = 'authenticated');
  end if;
end;
$$;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.chat_rooms(id) on delete cascade not null,
  sender_id uuid references public.profiles(id) on delete cascade not null,
  content text,
  attachment_url text,
  attachment_type text check (attachment_type in ('image', 'pdf')),
  status text not null default 'visible' check (status in ('visible', 'flagged', 'removed', 'hidden', 'quarantine')),
  moderation_reason text,
  created_at timestamptz not null default now(),
  constraint has_content_or_attachment check (content is not null or attachment_url is not null)
);

alter table public.chat_messages enable row level security;

-- Client: SELECT only for visible messages. NO client INSERT, UPDATE, or DELETE policies.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chat_messages'
      and policyname in ('Authenticated users can read visible chat messages', 'Authenticated users can view visible messages')
  ) then
    create policy "Authenticated users can read visible chat messages"
      on public.chat_messages for select
      using (auth.role() = 'authenticated' and status = 'visible');
  end if;
end;
$$;

-- Enable Realtime CDC publication for chat_messages
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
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

-- Reconcile existing live user_files (missing status & expires_at, nullable file_type, missing size check)
alter table public.user_files
  add column if not exists status text not null default 'confirmed';

alter table public.user_files
  add column if not exists expires_at timestamptz;

update public.user_files
set file_type = 'application/octet-stream'
where file_type is null;

alter table public.user_files
  alter column file_type set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relname = 'user_files'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%status%'
  ) then
    alter table public.user_files
      add constraint user_files_status_check check (status in ('pending', 'confirmed'));
  end if;

  if not exists (
    select 1 from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relname = 'user_files'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%file_size_bytes%'
  ) then
    alter table public.user_files
      add constraint user_files_file_size_bytes_check check (file_size_bytes >= 0);
  end if;
end;
$$;

alter table public.user_files enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_files'
      and policyname = 'Users can manage their own files'
  ) then
    create policy "Users can manage their own files"
      on public.user_files for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end;
$$;

-- ============================================================
-- 3. STUDY SCHEDULE ITEMS
-- ============================================================
create table if not exists public.study_schedule_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  topic text not null,
  scheduled_date date not null,
  duration_minutes int not null default 30 check (duration_minutes >= 20 and duration_minutes <= 90),
  completed boolean not null default false,
  source text not null default 'manual' check (source in ('manual', 'ai')),
  created_at timestamptz not null default now()
);

-- Reconcile missing duration check on existing live table (use NOT VALID if legacy rows ever exist)
do $$
begin
  if not exists (
    select 1 from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relname = 'study_schedule_items'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%duration_minutes%'
  ) then
    alter table public.study_schedule_items
      add constraint study_schedule_items_duration_minutes_check
      check (duration_minutes >= 20 and duration_minutes <= 90) not valid;
    alter table public.study_schedule_items
      validate constraint study_schedule_items_duration_minutes_check;
  end if;
end;
$$;

alter table public.study_schedule_items enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'study_schedule_items'
      and policyname in ('Users can manage their own schedule items', 'Users manage their own schedule')
  ) then
    create policy "Users can manage their own schedule items"
      on public.study_schedule_items for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end;
$$;

-- ============================================================
-- 4. STORAGE BUCKET CONFIGURATION & RLS POLICIES
-- ============================================================
insert into storage.buckets (id, name, public)
values
  ('chat-pending', 'chat-pending', false),
  ('chat-attachments', 'chat-attachments', false)
on conflict (id) do nothing;

-- Note: storage.objects already has RLS enabled on Supabase managed Postgres and
-- is owned by supabase_storage_admin; do not run ALTER TABLE storage.objects here.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname in (
        'Authenticated users can upload to chat-pending',
        'Users upload to their own pending folder'
      )
  ) then
    create policy "Authenticated users can upload to chat-pending"
      on storage.objects for insert
      with check (
        bucket_id = 'chat-pending'
        and auth.role() = 'authenticated'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'Service role manages chat-pending'
  ) then
    create policy "Service role manages chat-pending"
      on storage.objects for all
      using (
        bucket_id = 'chat-pending'
        and auth.role() = 'service_role'
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'Authenticated users can view chat-attachments'
  ) then
    create policy "Authenticated users can view chat-attachments"
      on storage.objects for select
      using (
        bucket_id = 'chat-attachments'
        and auth.role() = 'authenticated'
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'Service role manages chat-attachments'
  ) then
    create policy "Service role manages chat-attachments"
      on storage.objects for all
      using (
        bucket_id = 'chat-attachments'
        and auth.role() = 'service_role'
      );
  end if;
end;
$$;
