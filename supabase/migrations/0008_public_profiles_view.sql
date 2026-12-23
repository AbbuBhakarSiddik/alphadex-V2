-- 0008_public_profiles_view.sql
-- Safe, read-only display projection for Community Chat sender names & avatars.
-- Keeps public.profiles RLS strictly locked to auth.uid() = id (plus admins) so
-- role, metadata, and private fields are never exposed to other users.

create or replace view public.public_profiles
with (security_invoker = false)
as
select
  id,
  full_name,
  avatar_url
from public.profiles;

revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated, service_role;
