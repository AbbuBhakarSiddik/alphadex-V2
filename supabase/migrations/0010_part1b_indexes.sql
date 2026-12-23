-- 0010_part1b_indexes.sql
-- Adds ONLY the 2 indexes justified by live EXPLAIN ANALYZE (Part 1B):
-- 1. idx_content_items_channel_published: avoids Seq Scan on followed-channel feed lookup.
-- 2. idx_chat_messages_room_visible_keyset: enables Sort-free keyset pagination on visible chat messages.

create index if not exists idx_content_items_channel_published
  on public.content_items (channel_id, published_at desc)
  where channel_id is not null;

create index if not exists idx_chat_messages_room_visible_keyset
  on public.chat_messages (room_id, created_at desc, id desc)
  where status = 'visible';
