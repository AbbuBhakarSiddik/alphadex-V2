-- 0007_schema_fixes_and_seed.sql
-- Ensures full-text search index, seeds a default global chat room only when none exists,
-- and adds safe SECURITY DEFINER admin read policies for the Admin Console.

-- 1. Full-text search column & GIN index on content_items
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'content_items'
      and column_name = 'search_vector'
  ) then
    alter table public.content_items
      add column search_vector tsvector generated always as (
        to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
      ) stored;
  end if;
end;
$$;

create index if not exists idx_content_items_search_vector
  on public.content_items using gin(search_vector);

-- 2. Ensure chat_rooms.description & is_global exist, and seed a global room only if none exists
alter table public.chat_rooms add column if not exists description text;
alter table public.chat_rooms add column if not exists is_global boolean not null default true;

do $$
begin
  if not exists (select 1 from public.chat_rooms where is_global = true) then
    insert into public.chat_rooms (id, name, description, is_global)
    values (
      '00000000-0000-0000-0000-000000000001',
      'Global Learning Stream',
      'Connect with learners worldwide to share notes, questions, and discussions.',
      true
    )
    on conflict (id) do nothing;
  end if;
end;
$$;

-- 3. Safe admin helper & cross-user read policies for the Admin Console
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles' and policyname = 'Admins can view all profiles'
  ) then
    create policy "Admins can view all profiles"
      on public.profiles for select
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_actions' and policyname = 'Admins can view all user actions'
  ) then
    create policy "Admins can view all user actions"
      on public.user_actions for select
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_files' and policyname = 'Admins can view all file metadata'
  ) then
    create policy "Admins can view all file metadata"
      on public.user_files for select
      using (public.is_admin());
  end if;
end;
$$;
