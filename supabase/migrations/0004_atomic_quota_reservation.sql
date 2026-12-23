-- 0004_atomic_quota_reservation.sql
-- Transactional quota reservation with per-user advisory lock to eliminate TOCTOU race conditions.
-- Requires public.user_files.status and public.user_files.expires_at (ensured by 0002).

create or replace function public.reserve_upload_quota(
  p_user_id uuid,
  p_r2_key text,
  p_file_name text,
  p_file_size_bytes bigint,
  p_file_type text,
  p_max_quota_bytes bigint default 5368709120 -- 5 GB
)
returns boolean
language plpgsql
security definer
as $$
declare
  v_current_usage bigint;
begin
  -- 0. Caller authorization: prevent reserving quota on behalf of another user
  if auth.uid() is distinct from p_user_id and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Unauthorized: cannot reserve upload quota for another user.';
  end if;

  -- 1. Acquire transaction-level advisory lock on hashed user UUID to serialize concurrent uploads
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));

  -- 2. Calculate confirmed + active pending reservations
  select coalesce(sum(file_size_bytes), 0)
  into v_current_usage
  from public.user_files
  where user_id = p_user_id
    and status in ('confirmed', 'pending')
    and (expires_at is null or expires_at > now());

  -- 3. Check quota ceiling
  if (v_current_usage + p_file_size_bytes) > p_max_quota_bytes then
    return false;
  end if;

  -- 4. Atomically insert pending reservation row (expires in 1 hour)
  insert into public.user_files (
    user_id,
    r2_key,
    file_name,
    file_size_bytes,
    file_type,
    status,
    expires_at
  ) values (
    p_user_id,
    p_r2_key,
    p_file_name,
    p_file_size_bytes,
    p_file_type,
    'pending',
    now() + interval '1 hour'
  )
  on conflict (r2_key) do update
  set
    file_size_bytes = EXCLUDED.file_size_bytes,
    status = 'pending',
    expires_at = now() + interval '1 hour';

  return true;
end;
$$;
