-- 0006_feed_invalidation_triggers.sql
-- Server-side cache invalidation for feed_cache on user preference mutations (SECURITY DEFINER)

create or replace function public.invalidate_user_feed_cache()
returns trigger
language plpgsql
security definer
as $$
begin
  delete from public.feed_cache
  where user_id = coalesce(OLD.user_id, NEW.user_id);
  return null;
end;
$$;

drop trigger if exists tr_invalidate_feed_cache_interests on public.interests;
create trigger tr_invalidate_feed_cache_interests
after insert or update or delete on public.interests
for each row
execute function public.invalidate_user_feed_cache();

drop trigger if exists tr_invalidate_feed_cache_channels on public.followed_channels;
create trigger tr_invalidate_feed_cache_channels
after insert or update or delete on public.followed_channels
for each row
execute function public.invalidate_user_feed_cache();
