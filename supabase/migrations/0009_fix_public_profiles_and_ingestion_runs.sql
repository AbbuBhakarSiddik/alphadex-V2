-- 0009_fix_public_profiles_and_ingestion_runs.sql
-- 1. Lock down public.public_profiles privileges to SELECT only for authenticated & service_role.
--    (Fixes live default-privilege exposure where authenticated had INSERT/UPDATE/DELETE/TRUNCATE
--     on the security_invoker=false view, bypassing public.profiles RLS.)
-- 2. Add public.ingestion_runs audit table for scheduled content ingestion (RLS on, no client access).

-- ============================================================
-- 1. LOCK DOWN public.public_profiles
-- ============================================================
revoke all on public.public_profiles from public, anon, authenticated, service_role;
grant select on public.public_profiles to authenticated, service_role;

-- ============================================================
-- 2. CREATE public.ingestion_runs (service_role only)
-- ============================================================
create table if not exists public.ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows integer not null default 0 check (rows >= 0),
  error text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists idx_ingestion_runs_started_at
  on public.ingestion_runs (started_at desc);

alter table public.ingestion_runs enable row level security;

-- Defense in depth: revoke all direct privileges from public/anon/authenticated
-- and add NO client RLS policies. Only service_role can read/write ingestion_runs.
revoke all on public.ingestion_runs from public, anon, authenticated;
grant all on public.ingestion_runs to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ingestion_runs'
      and policyname = 'Service role manages ingestion runs'
  ) then
    create policy "Service role manages ingestion runs"
      on public.ingestion_runs for all
      using (auth.role() = 'service_role')
      with check (auth.role() = 'service_role');
  end if;
end;
$$;
