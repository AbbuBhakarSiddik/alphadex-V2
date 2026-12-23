-- 0005_moderation_log.sql
-- Audit log table for AI moderation decisions, resolved model identifiers, and latencies

create table if not exists public.moderation_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  content_type text not null check (content_type in ('text', 'image', 'pdf_text')),
  verdict text not null check (verdict in ('CLEAN', 'REJECT')),
  reason text,
  model_name text not null,
  latency_ms integer not null,
  created_at timestamptz not null default now()
);

alter table public.moderation_log enable row level security;

-- Only service_role can insert or select moderation logs (tamper-proof audit trail)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'moderation_log'
      and policyname = 'Service role manages moderation log'
  ) then
    create policy "Service role manages moderation log"
      on public.moderation_log for all
      using (auth.role() = 'service_role');
  end if;
end;
$$;
