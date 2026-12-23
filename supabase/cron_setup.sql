-- supabase/cron_setup.sql
-- Manual one-time setup script to schedule ingest-content and cleanup-expired-uploads
-- using Supabase Cron (pg_cron + pg_net) + Vault.
--
-- IMPORTANT: NEVER commit real keys into this file or any migration!
-- Run step 1 in Supabase SQL Editor replacing the placeholders with your actual values.

-- 1. Enable required extensions
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- 2. Store project URL & service_role key in Supabase Vault (run ONCE with real values in Dashboard SQL Editor):
-- select vault.create_secret('https://bluhvwsfpomsnvwgliir.supabase.co', 'project_url');
-- select vault.create_secret('<YOUR_SERVICE_ROLE_KEY>', 'service_role_key');

-- 3. Remove any previous versions of these jobs (idempotent)
select cron.unschedule('alphadex-ingest-content')
where exists (select 1 from cron.job where jobname = 'alphadex-ingest-content');

select cron.unschedule('alphadex-cleanup-expired-uploads')
where exists (select 1 from cron.job where jobname = 'alphadex-cleanup-expired-uploads');

-- 4. Schedule ingest-content every 6 hours (4 runs/day)
--    Current live (9 topics, 1 channel): ~911 YT units/run => ~3,644 units/day (36% of 10,000/day)
--    At 15 topics + 20 channels: ~1,555 YT units/run => ~6,220 units/day (62% of 10,000/day)
--    NewsAPI: 9 topics * 4 = 36 req/day (36% of 100/day free tier)
select cron.schedule(
  'alphadex-ingest-content',
  '0 */6 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/ingest-content',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{"mode":"all"}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

-- 5. Schedule cleanup-expired-uploads daily at 03:15 UTC
select cron.schedule(
  'alphadex-cleanup-expired-uploads',
  '15 3 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/cleanup-expired-uploads',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- 6. Verify scheduled jobs
select jobid, jobname, schedule, active from cron.job order by jobname;
