# Alphadex v2 — Phase 1 Data Pipeline Report

- **Project Ref:** `bluhvwsfpomsnvwgliir` (`Alphadex`)
- **Database Engine:** PostgreSQL `17.11` (hosted Supabase)
- **Date Completed:** `2026-12-23`
- **Status:** ✅ Complete (Pre-Check + Part 1A + Part 1B applied & verified live)
- **Predecessor:** [`PHASE0_REPORT.md`](file:///d:/alphadex-V2/PHASE0_REPORT.md)

> **Security Note:** This report contains zero passwords, tokens, API keys, or Vault secret values.

---

## 1. Executive Summary

Phase 1 moved external content ingestion out of user feed requests into a scheduled `service_role`-only worker, closed a critical privilege exposure found during the `public.public_profiles` pre-check, added Vault-backed Supabase Cron scheduling, converted `feed-rank` to a fast DB-only ranker with stale-cache fallback, added keyset chat pagination and cached feed pagination, and applied only the two indexes justified by live `EXPLAIN ANALYZE` plans.

| Stage | Scope | Status | Key Result |
| --- | --- | --- | --- |
| **Pre-Check** | Audit `public.public_profiles` privileges & quota baseline | ✅ Done | Found `authenticated` had `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` on `public_profiles` |
| **Part 1A (Gate 1)** | Migration `0009` + deploy & manually run `ingest-content` | ✅ Done (approved) | `public_profiles` locked to `SELECT`; `159` rows upserted (`911` YT units, `0` errors) |
| **Part 1A (Gate 2)** | DB-only `feed-rank` + `pg_cron`/`pg_net`/Vault setup | ✅ Done (approved) | `feed-rank` deployed; 2 active Cron jobs scheduled using Vault secrets |
| **Part 1B** | Chat keyset pagination + cached feed pagination + `0010` indexes | ✅ Done (approved) | Q1 **`104.2 ms → 0.37 ms` (`282×` faster)**; Q2 **`0.91 ms → 0.13 ms`** |

---

## 2. Pre-Check Finding & Fix (`0009`)

### Critical Exposure Caught on `public.public_profiles`
Because `public.public_profiles` is a single-table view with `security_invoker = false` (owned by `postgres`), Supabase's default `public` privileges granted **`arwdDxtm` (SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER)** to `authenticated`. Any signed-in user could previously modify or delete another user's profile through the view, bypassing `public.profiles` RLS.

### Fix Applied ([`0009_fix_public_profiles_and_ingestion_runs.sql`](file:///d:/alphadex-V2/supabase/migrations/0009_fix_public_profiles_and_ingestion_runs.sql))
- `REVOKE ALL` on `public.public_profiles` from `public, anon, authenticated, service_role`, then `GRANT SELECT` **only** to `authenticated, service_role`.
- Created `public.ingestion_runs (id, source, started_at, finished_at, rows, error, metadata)` with index `idx_ingestion_runs_started_at`, **RLS enabled**, **no client policies**, and all privileges revoked from `public, anon, authenticated`.

### Live Verification
- `has_table_privilege` confirmed `public`/`anon` = all `false`; `authenticated`/`service_role` = `SELECT` only on `public_profiles`; `ingestion_runs` = `service_role` only.
- `authenticated` `SELECT public_profiles` → `7` rows.
- `authenticated` `UPDATE` via `public_profiles` → **blocked (`42501`)**.
- `authenticated` `DELETE` via `public_profiles` → **blocked (`42501`)**.
- `authenticated` `SELECT` & `INSERT` on `ingestion_runs` → **blocked (`42501`)**.

---

## 3. Part 1A — Decoupled Ingestion Pipeline

### A. `ingest-content` Edge Function
File: [`supabase/functions/ingest-content/index.ts`](file:///d:/alphadex-V2/supabase/functions/ingest-content/index.ts) (deployed with `--no-verify-jwt`, gated internally by constant-time `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>` check).
- Fetches each **distinct** `interests.topic` (cap `25`) and `followed_channels.channel_id` (cap `50`) **once**.
- `12s` `AbortController` timeout on every external request.
- Expands short topic IDs (`cs` → `"Computer Science"`, `ai` → `"Artificial Intelligence Machine Learning"`, etc.), filters YouTube Shorts (`<= 60s`), skips `[Removed]` NewsAPI items, stores `channel_title` / `source_name` / `duration` metadata.
- Deduplicates in memory and upserts on `(source, external_id)`.
- Runs `youtube_channels`, `youtube_topics`, and `news` via `Promise.allSettled` — one failure never stops the others; every source logs a row in `public.ingestion_runs`.

### B. YouTube & NewsAPI Quota Calculation vs Measured Live Run
Live baseline: **9 distinct topics** (`ai`, `art`, `cs`, `finance`, `geography`, `health`, `math`, `photography`, `tech`) and **1 distinct followed channel**.

| Source | Estimated / Run | Measured Live Run | Rows Upserted | Error |
| --- | ---: | ---: | ---: | --- |
| `youtube_channels` | `1` unit + filter | **`2` YT units** | `9` | `null` |
| `youtube_topics` | `900` units + filter | **`909` YT units** | `61` | `null` |
| `news` | `9` NewsAPI reqs | **`9` NewsAPI reqs** | `89` | `null` |
| **Total** | **`~911` YT units** | **`911` YT units (`10.8s`)** | **`159`** | **0 errors** |

- **Catalog impact:** `content_items` went from `1,842` → **`1,980`** (`news`: `1,423`, `youtube`: `557`), **`0` duplicate `(source, external_id)` pairs**.
- **Daily budget at every 6 hours (`0 */6 * * *`, 4 runs/day):**
  - Current live (9 topics, 1 channel): **`~3,644` YT units/day (36% of 10,000)**, **`36` NewsAPI reqs/day (36% of 100)**.
  - Growth scenario (15 topics, 20 channels): **`~6,220` YT units/day (62%)**, **`60` NewsAPI reqs/day (60%)**.

### C. DB-Only `feed-rank`
File: [`supabase/functions/feed-rank/index.ts`](file:///d:/alphadex-V2/supabase/functions/feed-rank/index.ts) (previous ingest-on-demand version saved at gitignored `backups/phase1_rollback/feed-rank_index.ts`, `19,163` B).
- **Zero external API calls** (`YOUTUBE_API_KEY` / `NEWSAPI_KEY` removed).
- Preserves scoring formula `S = 40 * 0.5^(max(0, dt)/48) + 30F + 4P + 8M + 6E`, Unicode word-boundary matcher, and deterministic tie-breaks.
- **New user / new topic handling:** expands topic IDs when querying `content_items`; supplements with recent `content_items` if matched candidates `< 10`.
- **Stale-cache fallback:** serves existing `feed_cache` with `stale: true` if ranking throws an error.

### D. Supabase Cron + Vault Scheduling
Template (zero secrets in repo): [`supabase/cron_setup.sql`](file:///d:/alphadex-V2/supabase/cron_setup.sql).
- Enabled extensions `pg_cron` and `pg_net` (`supabase_vault` `0.3.1` was already installed).
- Stored `project_url` and `service_role_key` directly inside **Supabase Vault** via stdin (never written to disk, logs, or migrations).
- Active jobs verified in `cron.job`:
  - `alphadex-ingest-content` — `0 */6 * * *` (`active = t`)
  - `alphadex-cleanup-expired-uploads` — `15 3 * * *` (`active = t`)

---

## 4. Part 1B — Pagination & `EXPLAIN ANALYZE` Tuning

### A. Live `EXPLAIN ANALYZE` Before vs After (`bluhvwsfpomsnvwgliir`)

| Query | Before | After | Change |
| --- | --- | --- | --- |
| **Q1** `feed-rank` topic lookup | `104.209 ms` (`Seq Scan`, `301` buffers, `1,924` filtered) | **`0.369 ms`** (`Bitmap Index Scan` on `idx_content_items_search_vector`, `66` buffers) | **`282×` faster** (switched `ILIKE` → GIN `to_tsquery`) |
| **Q2** `feed-rank` followed `channel_id` | `0.907 ms` (`Seq Scan`, `268` buffers) | **`0.125 ms`** (`Index Scan` on `idx_content_items_channel_published`, `2` buffers) | **`7.3×` faster**, scales O(log n) |
| **Q4** `chat_messages` keyset page | `1.744 ms` (`Bitmap Index Scan` + `Sort`) | **`0.087 ms`** (4 rows total; partial index kicks in as volume grows) | Index ready for Sort-free keyset scan |
| **Q3, Q5–Q10** | `0.8–3.3 ms` (existing indexes) | Unchanged | No unnecessary indexes added |

### B. Indexes Added ([`0010_part1b_indexes.sql`](file:///d:/alphadex-V2/supabase/migrations/0010_part1b_indexes.sql))
- `idx_content_items_channel_published` on `public.content_items (channel_id, published_at desc) where channel_id is not null`
- `idx_chat_messages_room_visible_keyset` on `public.chat_messages (room_id, created_at desc, id desc) where status = 'visible'`

### C. Pagination Implemented (No UI Redesign)
- **Chat keyset pagination:**
  - [`src/features/chat/api.ts`](file:///d:/alphadex-V2/src/features/chat/api.ts): `CHAT_PAGE_SIZE = 30`, `fetchMessagesPage(roomId, { limit, before })` using `(created_at, id)` cursor + `limit + 1` `hasMore`.
  - [`src/features/chat/hooks.ts`](file:///d:/alphadex-V2/src/features/chat/hooks.ts): `hasMore`, `isLoadingMore`, `loadMore()` (deduped merge preserving realtime `INSERT` / `UPDATE` / `DELETE`).
  - [`app/(tabs)/global-chat.tsx`](file:///d:/alphadex-V2/app/(tabs)/global-chat.tsx): **Load older messages** pill in `ListHeaderComponent` when `hasMore` is true.
- **Cached ranked-feed pagination:**
  - [`supabase/functions/feed-rank/index.ts`](file:///d:/alphadex-V2/supabase/functions/feed-rank/index.ts): accepts `{ forceRefresh, offset, limit }`, keeps full ranked list cached in `feed_cache`, returns `{ items, generated_at, total, offset, limit, hasMore, nextOffset }`. Uses GIN `to_tsquery` for topics with `ILIKE` fallback only when `< 10` candidates match.
  - [`src/features/feed/types.ts`](file:///d:/alphadex-V2/src/features/feed/types.ts), [`api.ts`](file:///d:/alphadex-V2/src/features/feed/api.ts), [`store.ts`](file:///d:/alphadex-V2/src/features/feed/store.ts), [`hooks.ts`](file:///d:/alphadex-V2/src/features/feed/hooks.ts): `FEED_PAGE_SIZE = 20`, `setPage`, deduped `appendPage`, `loadMore()`.
  - [`app/(tabs)/feed.tsx`](file:///d:/alphadex-V2/app/(tabs)/feed.tsx): wired `onEndReached={loadMore}` + footer spinner.

### D. Config & Docs
- [`tsconfig.json`](file:///d:/alphadex-V2/tsconfig.json): excluded `"backups"` so the rollback `.ts` copy doesn't pollute `tsc`.
- [`CLAUDE.md`](file:///d:/alphadex-V2/CLAUDE.md): updated with `0009`, `0010`, `ingest-content`, DB-only `feed-rank`, Cron jobs, pagination, and rollback backup location.

---

## 5. Final Live State (`bluhvwsfpomsnvwgliir`)

- **Migrations recorded (`supabase_migrations.schema_migrations`):** `0001` through `0010` (**10 rows**).
- **Edge Functions deployed in Phase 1:** `ingest-content` (new), `feed-rank` (updated twice: DB-only, then GIN + pagination).
- **Auth gates verified (no-JWT / anon POST → HTTP `401`):** `feed-rank`, `search-content`, `ingest-content`, `cleanup-expired-uploads`.
- **Active Cron jobs:** `alphadex-ingest-content` (`0 */6 * * *`), `alphadex-cleanup-expired-uploads` (`15 3 * * *`).
- **Vault secrets stored (names only):** `project_url`, `service_role_key`.
- **Catalog:** `1,980` `content_items` (`news`: `1,423`, `youtube`: `557`), `0` duplicates.

---

## 6. What Was Tested vs Not Tested

### Tested
- Live `0009` privilege matrix & `42501` rejection checks on `public_profiles` and `ingestion_runs`.
- Live `ingest-content` anon `401` rejection + manual `service_role` run (`159` rows, `911` YT units, `0` errors) + duplicate check (`0`).
- Live `401` checks on `feed-rank`, `search-content`, `ingest-content`, `cleanup-expired-uploads`.
- Live `EXPLAIN ANALYZE` before & after on Q1–Q10 (Q1 `282×` faster, Q2 `7.3×` faster).
- `npx tsc --noEmit`: **0 errors**.
- `npm test -- --watchAll=false`: **15/15 passed**.

### Not Tested Yet
- **Signed-in end-to-end device/HTTP smoke tests** for scrolling Feed pagination, Search + arXiv interleaving, stale-cache fallback, cold-start user feed, and Chat **Load older messages** + concurrent realtime events (only 4 messages exist live, so `hasMore` stays `false` until > 30 exist).
- **First automatic Cron execution** in `cron.job_run_details` (wait for next `0 */6 * * *` and `15 3 * * *` runs).
- **Simulated provider failure / timeout** in `ingest-content` against a deliberately invalid key (implemented via `Promise.allSettled` + `AbortController`).

---

## 7. Rollback Paths & Remaining Cleanup

- **Rollback `feed-rank`:** copy `backups/phase1_rollback/feed-rank_index.ts` over `supabase/functions/feed-rank/index.ts` and redeploy `feed-rank`.
- **Rollback `0010` indexes:** `drop index if exists idx_content_items_channel_published, idx_chat_messages_room_visible_keyset;`
- **Pause Cron jobs:** `select cron.unschedule('alphadex-ingest-content');` / `select cron.unschedule('alphadex-cleanup-expired-uploads');`
- **Cleanup reminders:**
  1. Delete `.env.phase0.local` and revoke the temporary `alphadex-phase0` access token in Supabase Dashboard.
  2. Move `GEMINI_API_KEY` and `YOUTUBE_API_KEY` out of `.env.local` into `supabase secrets set` (keep only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`).
  3. Rotate your DB password if not already rotated after Phase 0 Step 1.
