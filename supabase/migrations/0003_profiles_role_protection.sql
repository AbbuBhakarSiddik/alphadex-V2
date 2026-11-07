-- 0003_profiles_role_protection.sql
-- Enforces privilege escalation prevention on profiles.role

create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer as $$
begin
  -- Disallow modifying role unless invoked by the service role
  if NEW.role is distinct from OLD.role and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Unauthorized: Only service_role can alter user roles.';
  end if;
  return NEW;
end;
$$;

drop trigger if exists tr_protect_profile_role on public.profiles;
create trigger tr_protect_profile_role
before update on public.profiles
for each row
execute function public.protect_profile_role();
