# Alphadex v2 — Phase 0 Database Safety & Consistency Report

- **Project Ref:** `bluhvwsfpomsnvwgliir` (`Alphadex`)
- **Database Engine:** PostgreSQL `17.11` (hosted Supabase)
- **Date Completed:** `2026-12-22`
- **Status:** ✅ Complete (all 6 steps + 2 follow-up chat/profile fixes applied & verified live)
- **Data Loss:** **None** — all **1,822** pre-existing `public` rows preserved identically

> **Security Note:** This report contains zero passwords, tokens, API keys, or backup row data.

---

## 1. Executive Summary

Phase 0 brought the live Supabase database (`bluhvwsfpomsnvwgliir`) into a safe, verified, and migration-tracked state matching the repository (`0001`–`0008`), fixed a live privilege-escalation vulnerability (`profiles.role`), closed a cross-user quota-reservation authorization gap, eliminated two Community Chat bugs without weakening `profiles` RLS, and rehearsed everything first in an isolated local PostgreSQL 17 Docker container.

| Step | Scope | Status | Verification |
| --- | --- | --- | --- |
| **Step 1** | Read-only live inspection | ✅ Done | `default_transaction_read_only=on` catalog queries + zero-row probes |
| **Step 2** | Read-only backup | ✅ Done | 5 non-empty files in gitignored `backups/phase0_2026-12-22T16-08-30/` (1,822 rows) |
| **Step 3** | Urgent security fix (`0003`) | ✅ Done (approved) | `tr_protect_profile_role` enabled (`tgenabled = O`), live escalation test blocked |
| **Step 4** | Idempotent reconciliation plan | ✅ Done | `0002`, `0004`, `0005`, `0007` hardened; app & Edge Function columns audited |
| **Step 5** | Local rehearsal (Docker PG 17) | ✅ Done | Live-mirror DB (2 idempotency passes), fresh DB (`0001`–`0007`), `T1`–`T9` passed |
| **Step 6** | Production apply & verification | ✅ Done (approved) | `0001`–`0007` recorded, 12 tables / 5 functions / 4 triggers / 1,822 rows, `T1`–`T6` passed |
| **Follow-up** | Dynamic room ID + `public_profiles` (`0008`) | ✅ Done (approved) | `0001`–`0008` recorded, `anon` blocked (`42501`), `profiles` RLS unchanged |

---

## 2. What Was Wrong (Verified Live in Step 1)

1. **Critical Role-Escalation Vulnerability (`profiles.role`):**
   - `public.protect_profile_role()` and trigger `tr_protect_profile_role` were **missing** live.
   - Because `profiles` allowed `UPDATE` where `auth.uid() = id`, any authenticated user could escalate their own `role` to `'admin'`.
   - Live check confirmed **`0` rows** currently had `role = 'admin'`.
2. **Inaccurate Historical Notes (`eval/live_schema_dump.sql`):**
   - Historical docs falsely claimed column drift (`profiles.display_name`, `user_actions.content_item_id`, `user_actions.action_type`, `followed_channels.thumbnail_url`).
   - Live inspection proved `profiles`, `user_actions`, and `followed_channels` already matched `0001_init.sql` and the codebase (`profiles.full_name`, `user_actions.(content_id, action)`).
3. **Actual Live Schema Drift & Missing Objects:**
   - `supabase_migrations.schema_migrations` contained **0 rows** (nothing was tracked).
   - `user_files` was missing `status` and `expires_at`, had nullable `file_type`, and lacked `CHECK (file_size_bytes >= 0)` — which would break `0004` (`reserve_upload_quota`), `confirm-upload`, and `cleanup-expired-uploads`.
   - `public.moderation_log` table (`0005`) did **not** exist live.
   - Missing functions: `protect_profile_role()`, `reserve_upload_quota()`, `invalidate_user_feed_cache()`, `is_admin()`.
   - Missing triggers: `tr_protect_profile_role`, `tr_invalidate_feed_cache_interests`, `tr_invalidate_feed_cache_channels`.
   - `chat_rooms` had `is_global boolean NOT NULL DEFAULT true` and **no `description` column** (which would make `0007` fail).
   - Live global chat room UUID was **`69b957f2-7a66-4e80-a6c4-489f2433c4fa`** (`Global`, holding **4 existing messages**), whereas `0007` and `app/(tabs)/global-chat.tsx` hardcoded `00000000-0000-0000-0000-000000000001`.
   - `study_schedule_items` lacked `CHECK (duration_minutes >= 20 AND duration_minutes <= 90)`.
   - `storage.objects` was missing `Authenticated users can view chat-attachments` (required for `createSignedUrl()`) and `service_role` policies for both private buckets.
   - `chat_messages` used `status IN ('visible', 'flagged', 'removed')` (differed from `0002`'s list) and already had `has_content_or_attachment` check + no client write policies.
4. **Migration Idempotency & Security Gaps:**
   - `0002` and `0005` used bare `CREATE POLICY` statements (would fail on existing live policies or create duplicates), and `0002` ran `ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY` (owned by `supabase_storage_admin` on managed Supabase).
   - `0004`'s `reserve_upload_quota()` (`SECURITY DEFINER`) accepted `p_user_id` without checking `auth.uid() = p_user_id`, allowing a signed-in user to reserve quota on behalf of another user.
   - `profiles` SELECT RLS strictly restricted reads to `auth.uid() = id`, causing other users in Community Chat to display as `"Anonymous"`.
   - `.gitignore` did not ignore `backups/`.

---

## 3. What Changed

### A. Backup (Step 2 — Gitignored)
Directory: `backups/phase0_2026-12-22T16-08-30/` (verified ignored by `.gitignore:56:backups/`):

| File | Size | Contents |
| --- | ---: | --- |
| `roles.sql` | 476 B | Non-system role names (no password hashes) |
| `schema_public.sql` | 13,439 B | Public schema catalog DDL (tables, columns, constraints, indexes, functions, triggers, RLS, Realtime) |
| `data_public.sql` | 1,572,465 B | All **1,822** rows across all 11 `public` tables (`INSERT ... ON CONFLICT DO NOTHING`) |
| `storage_metadata.sql` | 1,773 B | `storage.buckets` and `storage.objects` metadata rows |
| `policies_and_triggers.txt` | 4,059 B | Snapshot of `public` & `storage.objects` policies and triggers |

> **Backup exclusions:** `auth.*` tables (`auth.users`, identities, sessions, password hashes), role passwords, binary file blobs in Supabase Storage & Cloudflare R2, Edge Function source/secrets, Vault secrets, and `pg_cron` jobs. Local `pg_dump` was `16.16` vs server `17.11` (refused by version check), so the backup was exported via read-only `psql` catalog DDL + JSON-to-`INSERT`.

### B. Repository & Migration Fixes
- [`.gitignore`](file:///d:/alphadex-V2/.gitignore): Added `backups/`, `supabase/backups/`, `*.backup.sql`, `*.dump`.
- [`CLAUDE.md`](file:///d:/alphadex-V2/CLAUDE.md): Updated schema notes, dynamic chat room lookup, and `0008` documentation.
- [`0002_core_schema_and_policies.sql`](file:///d:/alphadex-V2/supabase/migrations/0002_core_schema_and_policies.sql):
  - Reconciles `user_files` (`status`, `expires_at`, `file_type` backfill → `NOT NULL`, `status` & `file_size_bytes >= 0` checks) **before `0004` runs**.
  - Adds `chat_rooms.description` and `chat_rooms.is_global` (`IF NOT EXISTS`).
  - Adds `study_schedule_items` `duration_minutes` `20..90` check (`NOT VALID` → `VALIDATE`).
  - Preserves live `chat_messages` statuses (`visible`, `flagged`, `removed`, `hidden`, `quarantine`) and `has_content_or_attachment`.
  - Wraps all `CREATE POLICY` statements in `pg_policies` guards (recognizing existing live policy names to avoid duplicates).
  - Removes `ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`; adds `Authenticated users can view chat-attachments` and `service_role` storage policies.
- [`0003_profiles_role_protection.sql`](file:///d:/alphadex-V2/supabase/migrations/0003_profiles_role_protection.sql): Applied verbatim in Step 3 (`protect_profile_role()` + `tr_protect_profile_role`).
- [`0004_atomic_quota_reservation.sql`](file:///d:/alphadex-V2/supabase/migrations/0004_atomic_quota_reservation.sql): Added caller authorization guard (`auth.uid() IS DISTINCT FROM p_user_id AND auth.role() <> 'service_role'`).
- [`0005_moderation_log.sql`](file:///d:/alphadex-V2/supabase/migrations/0005_moderation_log.sql): Added idempotent policy guard.
- [`0006_feed_invalidation_triggers.sql`](file:///d:/alphadex-V2/supabase/migrations/0006_feed_invalidation_triggers.sql): Applied to live (`invalidate_user_feed_cache()` + triggers on `interests` & `followed_channels`).
- [`0007_schema_fixes_and_seed.sql`](file:///d:/alphadex-V2/supabase/migrations/0007_schema_fixes_and_seed.sql): Ensures `chat_rooms.description`/`is_global`, seeds a default global room **only if none exists** (preserving live room `69b957f2-7a66-4e80-a6c4-489f2433c4fa`), creates `public.is_admin()`, and adds 3 admin SELECT policies (`profiles`, `user_actions`, `user_files`).
- [`0008_public_profiles_view.sql`](file:///d:/alphadex-V2/supabase/migrations/0008_public_profiles_view.sql): Added read-only view `public.public_profiles` (`id`, `full_name`, `avatar_url` only) granted to `authenticated` & `service_role`, revoked from `public` & `anon`. `public.profiles` RLS stays locked to `auth.uid() = id`.

### C. Follow-Up App Fixes
- [`src/features/chat/api.ts`](file:///d:/alphadex-V2/src/features/chat/api.ts): Added `fetchGlobalRoomId()` (queries `chat_rooms` where `is_global = true`, ordered by `created_at ASC`) and `fetchPublicProfiles()` (reads `public_profiles` with fallback to `profiles`). Removed `profiles` join from `fetchMessages()`.
- [`src/features/chat/hooks.ts`](file:///d:/alphadex-V2/src/features/chat/hooks.ts): Handles empty `roomId` during lookup and uses `fetchPublicProfiles()` for realtime `INSERT` sender enrichment.
- [`app/(tabs)/global-chat.tsx`](file:///d:/alphadex-V2/app/(tabs)/global-chat.tsx): Removed hardcoded UUID `00000000-0000-0000-0000-000000000001`, resolves room dynamically with loading/error/retry UI, and disables Send until resolved.

---

## 4. Final Live Database State (`bluhvwsfpomsnvwgliir`)

- **Migrations recorded (`supabase_migrations.schema_migrations`):** `0001` through `0008` (**8 rows**).
- **Tables (all 12 with RLS enabled):** `chat_history` (8), `chat_messages` (4), `chat_rooms` (1 — `69b957f2-7a66-4e80-a6c4-489f2433c4fa`), `content_items` (1,783), `feed_cache` (4), `followed_channels` (1), `interests` (13), `moderation_log` (0), `profiles` (7), `study_schedule_items` (0), `user_actions` (1), `user_files` (0).
- **Views:** `public.public_profiles` (`id`, `full_name`, `avatar_url`).
- **Admin profiles (`role = 'admin'`):** **0**.
- **Functions (all `SECURITY DEFINER`):** `handle_new_user`, `protect_profile_role`, `reserve_upload_quota`, `invalidate_user_feed_cache`, `is_admin`.
- **Triggers (all enabled, `tgenabled = O`):** `auth.users.on_auth_user_created`, `public.profiles.tr_protect_profile_role`, `public.interests.tr_invalidate_feed_cache_interests`, `public.followed_channels.tr_invalidate_feed_cache_channels`.
- **Storage buckets (both private, `public = false`):** `chat-pending`, `chat-attachments` (5 `storage.objects` policies active).
- **Realtime publication (`supabase_realtime`):** `public.chat_messages`.

---

## 5. What Was Tested

### Local Rehearsal (`postgres:17-alpine` Docker container — removed after run)
- **Live-mirror DB + fake legacy rows (including `NULL` `user_files.file_type`):**
  - Applied `0002`–`0007` **twice** (pass 1 + pass 2 idempotency check) with zero errors and zero duplicate rooms/data loss.
- **Fresh DB build (`0001`–`0007`):** Created all 12 `public` tables and 1 default global room cleanly.
- **Security & RLS tests (`T1`–`T9`) under real `authenticated` / `service_role` roles:**
  - `PASS T1`: User A blocked from escalating `profiles.role`.
  - `PASS T2`: User A updated own `full_name`.
  - `PASS T3`: User A sees `0` rows of User B's private data & `moderation_log`.
  - `PASS T4`: User A cannot update/delete User B's rows.
  - `PASS T5`: Direct `INSERT` into `chat_messages` blocked by RLS (`42501`).
  - `PASS T6a / T6b`: Cross-user `reserve_upload_quota` blocked; own reservation succeeded.
  - `PASS T7`: `feed_cache` invalidated by trigger on `interests` `INSERT`.
  - `PASS T8`: `is_admin()` returned `false` for normal user.
  - `PASS T9`: All legacy rows preserved (`rooms = 1`, `msgs = 1`, `file_type` backfilled, `status = 'confirmed'`).

### Live Production Verification (`bluhvwsfpomsnvwgliir`)
- **Step 3:** `tr_protect_profile_role` enabled; escalation under `request.jwt.claim.role = 'authenticated'` blocked.
- **Step 6:** `T1`–`T6` all passed (`SET LOCAL ROLE authenticated`, zero rows mutated); row counts match **1,822** pre-migration rows + `moderation_log = 0`.
- **Migration `0008`:** `anon` blocked from `public_profiles` (`42501`); `authenticated` reads **7** `public_profiles`, **0** other users' private `profiles` rows, and resolves global room `69b957f2-7a66-4e80-a6c4-489f2433c4fa`.

### App & Edge Function Verification
- `npx supabase@latest functions deploy search-content`: **deployed** to `bluhvwsfpomsnvwgliir`.
- `npx tsc --noEmit`: **0 errors** (re-verified after Expo SDK 57 patch updates).
- `npm test -- --watchAll=false`: **15/15 passed** (`src/features/feed/__tests__/scoring.test.ts`).

---

## 6. Unverified Items & Remaining Cleanup

### Unverified (End-to-End Live / Device)
- **Real JWT HTTP tests** from two live test accounts through the deployed app and Edge Functions (production verification ran via Postgres `SET LOCAL ROLE authenticated` with no throwaway auth users created).
- **Cloudflare R2 live flow** (`get-upload-url` → PUT → `confirm-upload` → `delete-file`) and `chat-attachments` signed URLs on a physical device.
- **Google OAuth PKCE deep-link callback** (`alphadex://auth-callback`) on physical iOS/Android hardware.
- **Native PG 17 `pg_dump`** (current backup used `psql` DDL + JSON-to-`INSERT`).

### Remaining Manual Actions
1. **Delete `.env.phase0.local`** (still present on disk) and **revoke** the temporary `alphadex-phase0` access token in Supabase Dashboard.
2. **Rotate your Supabase DB password** if not already rotated after the earlier Node `Invalid URL` stack trace during Step 1.
3. **Move server-only keys** (`GEMINI_API_KEY`, `YOUTUBE_API_KEY`) out of `.env.local` into `supabase secrets set` so only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` remain in `.env.local`.
4. **Deploy updated `feed-rank` Edge Function:**
   ```powershell
   npx supabase@latest functions deploy feed-rank
   ```
5. **Confirm `alphadex://auth-callback`** is allowlisted in **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.
6. *(Optional)* Clean up the unused `dazzling_rhodes` container / `postgres:17-alpine` image in Docker Desktop.
7. *(Optional)* Confirm in Supabase SQL Editor via `npx supabase@latest migration list` that `0001`–`0008` show synced.
