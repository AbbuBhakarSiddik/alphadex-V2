# Alphadex v2 — Project Report

> **Date:** 2026-12-23 · **App Version:** `1.0.0` · **Supabase Project Ref:** `bluhvwsfpomsnvwgliir` (`PostgreSQL 17.11`)  
> **Primary Platform Tested:** Android (iOS and Web not yet tested) · **Security Note:** This report contains zero API keys, tokens, passwords, or personal user data.

---

## Documentation vs. Code Differences (Source-of-Truth Audit)

Where older docs disagreed with the codebase or live database, this report trusts the **code, migrations, and live verified runs**:

| Document | Old Statement | Actual Code / Live Reality |
| --- | --- | --- |
| `CLAUDE.md` (Section 3) | Lists migrations `0001`–`0007` and `10` Edge Functions | **`0001`–`0010`** (10 migrations) and **`11` Edge Functions** (`_shared` excluded) |
| `CLAUDE.md` (Section 2) | `expo ~57.0.32`, `expo-router ~57.0.30` | `package.json` has `expo ~57.0.34`, `expo-router ~57.0.32`, `expo-auth-session ~57.0.17`, `expo-dev-client ~57.0.22`, `expo-image-picker ~57.0.22`, `expo-linking ~57.0.14` |
| `CLAUDE.md` (Section 5 & 9) | Notes `user_files` missing `status`/`expires_at`, `moderation_log` missing, and `0002`–`0007` pending | All **10 migrations (`0001`–`0010`) are applied and recorded** live on `bluhvwsfpomsnvwgliir` |
| `CLAUDE.md` (Section 6) | Says missing `YOUTUBE_API_KEY`/`NEWSAPI_KEY` skip sources inside `feed-rank` | `feed-rank` is now **DB-only**; external ingestion runs inside `ingest-content` |
| `CLAUDE.md` (Section 10) | Suggests adding pagination to `feed-rank` and `chat_messages` as future work | Both are **already implemented** (Phase 1B) |
| `DESIGN.md` (Section 5.3) | Omits keyset pagination and dynamic room lookup in `global-chat.tsx` | `global-chat.tsx` resolves room ID dynamically via `fetchGlobalRoomId()` and shows **Load older messages** when `hasMore` is true |
| `eval/live_schema_dump.sql` | Lists `profiles.display_name`, `user_actions.(content_item_id, action_type)` | Live DB and `0001_init.sql` use `profiles.full_name` and `user_actions.(content_id, action)` |
| `eval/RESULTS.md` & `eval/versions.json` | Lists `gemini-pro-latest` and `gemini-flash-latest` | Code now uses exact IDs: **`gemini-3.8-flash`** (Tutor & Study Plan) and **`gemini-3.5-flash-lite`** (Moderation) |
| `README.md` / `PROJECT_STATUS.md` | Older snapshots from earlier phases | Superseded by current source code, `CLAUDE.md`, `PHASE0_REPORT.md`, and `PHASE1_REPORT.md` |

---

## 1. Title, Problem Statement, and Objectives

### Title
**Alphadex v2** — A Personalized, AI-Assisted Cross-Platform Learning Hub

### Problem Statement
Students and self-learners juggle separate apps for video tutorials, news articles, research papers, study notes, schedules, AI tutoring, and group chat. In an earlier v1 design, feeds were global instead of personalized, external API ingestion ran inside user requests (burning quota and slowing screens), and community/storage workflows lacked strict server-side security checks.

### Objectives
1. **Personalize learning feeds** per user using interests, followed YouTube channels, recency, and past likes/saves — backed by a scheduled ingestion pipeline.
2. **Unify discovery** across YouTube videos, tech/learning news, and arXiv research papers in one search screen.
3. **Provide safe AI assistance** with a context-aware AI Study Guide, an AI Study Plan generator with strict validation, and fail-closed AI chat moderation.
4. **Offer private cloud study storage** (Cloudflare R2) with atomic quota protection and magic-byte verification.
5. **Enforce real database security** with Row Level Security (RLS), role-escalation protection, server-only moderation/ingestion logs, and zero fake UI data.

---

## 2. System Architecture

```mermaid
flowchart LR
    App["Mobile & Web App\n(Expo / React Native)"]
    Auth["Supabase Auth\n(Email, Google PKCE)"]
    EF["Supabase Edge Functions\n(11 Deno Functions)"]
    DB["PostgreSQL 17.11\n(13 Public Tables + View + RLS)"]
    SBStorage["Supabase Storage\n(chat-pending, chat-attachments)"]
    RT["Supabase Realtime\n(chat_messages CDC)"]
    R2["Cloudflare R2\n(Private User Vault)"]
    Cron["Supabase Cron\n(pg_cron + pg_net + Vault)"]
    YT["YouTube Data API v3"]
    News["NewsAPI"]
    Arxiv["arXiv Public API"]
    Gemini["Google Gemini\n(3.8-flash / 3.5-flash-lite)"]
    Groq["Groq Fallback\n(openai/gpt-oss-20b)"]

    App --> Auth
    App --> EF
    App --> DB
    App --> SBStorage
    RT --> App
    App -- "Presigned PUT" --> R2

    Cron -- "0 */6 * * * (service_role)" --> EF
    Cron -- "15 3 * * * (service_role)" --> EF

    EF --> DB
    EF --> SBStorage
    EF --> R2
    EF --> YT
    EF --> News
    EF --> Arxiv
    EF --> Gemini
    EF --> Groq
```

### Data Flow Summary
- **App → Supabase Auth:** Email/password and Google OAuth (PKCE) issue JWT sessions stored in `SecureStore` (native) or `AsyncStorage` (web).
- **App → PostgreSQL / Realtime:** Direct reads/writes only on RLS-scoped user tables (`interests`, `followed_channels`, `user_actions`, `study_schedule_items`, `chat_history`, `user_files`, `public_profiles`). Realtime streams `chat_messages` updates to clients.
- **App → Edge Functions:** All sensitive actions (ranking, search, AI tutor, study plan, chat send + moderation, R2 URL signing/confirm/delete) pass through `invokeEdgeFunction()` with user JWT verification.
- **App → Cloudflare R2:** Files upload directly from the device to R2 using short-lived presigned PUT URLs created by `get-upload-url`, then `confirm-upload` verifies size and magic bytes.
- **Cron → Edge Functions:** `pg_cron` and `pg_net` read `project_url` and `service_role_key` from **Supabase Vault** to trigger `ingest-content` every 6 hours and `cleanup-expired-uploads` daily at `03:15 UTC`.
- **AI Providers:** `ai-tutor-chat` and `generate-study-plan` call `gemini-3.8-flash` first and fall back to Groq (`openai/gpt-oss-20b`). `send-chat-message` uses `gemini-3.5-flash-lite` exclusively and fails closed.

---

## 3. Features

| Feature | Description | User Flow | Backend Used |
| --- | --- | --- | --- |
| **Auth & Onboarding** | Email/password sign-up, login, password reset, Google OAuth (PKCE), mandatory topic selection (`>= 3` topics) | Landing → Register/Login → Pick `>= 3` interests → Feed | Supabase Auth, `handle_new_user()` trigger, `profiles`, `interests` |
| **Personalized Feed** | Paginated bento feed (`20`/page) ranked per user with word-boundary topic filters, Like/Save, hide, share, and **Explain** handoff | Browse Feed → Filter (`All`/`Videos`/`Articles`/topics) → Scroll to load more → Tap card or **Explain** | `feed-rank` (DB-only), `feed_cache`, `content_items`, `user_actions`, `ingest-content` (Cron) |
| **Manage Interests & Channels** | Edit canonical study topics and search/follow YouTube channels | Profile/Feed → Manage Interests → Search channel → Follow → Save (invalidates cache) | `interests`, `followed_channels`, `search-channels`, `tr_invalidate_feed_cache_*` |
| **Unified Search** | Single search bar combining local catalog and arXiv research papers with live type counts | Search → Debounced (`450 ms`) or instant submit → Filter (`All`/`Videos`/`Articles`/`Papers`) → Open URL | `search-content` (Postgres GIN `search_vector` + arXiv HTTPS) |
| **AI Study Guide** | Context-aware Markdown tutor chat receiving learner interests, liked/saved titles, and last 10 turns; supports **Explain** shortcut from Feed | Assistant tab (or Feed **Explain**) → Ask question → Receive reply → Retry if failed | `ai-tutor-chat` (`gemini-3.8-flash` → Groq `openai/gpt-oss-20b`), `chat_history` |
| **Community Chat** | Realtime moderated global room supporting text (`<= 2,000` chars), images, and text-readable PDFs (`<= 3 MB`) with keyset pagination (`30`/page) | Community tab → Read messages / Load older → Send text or upload image/PDF → Appears live if clean | `send-chat-message` (`gemini-3.5-flash-lite`), `chat-pending`, `chat-attachments`, `chat_rooms`, `chat_messages`, `public_profiles`, `moderation_log`, Realtime |
| **Study Schedule** | AI-generated study plans (`3`, `7`, or `14` days) plus manual session CRUD (`20–90` min) with local-date grouping | Feed Hero / Profile → Study Schedule → Generate AI plan or Add manual session → Toggle done / Delete | `generate-study-plan` (`gemini-3.8-flash` → Groq `openai/gpt-oss-20b`), `study_schedule_items` |
| **Cloud Storage (Vault)** | Private per-user file storage (`5 GB` total, `100 MB`/file) for PDF, PNG, JPEG, WEBP, TXT, JSON, ZIP | Profile → Cloud Storage → Pick file → Upload → Filter / Delete | `get-upload-url`, `confirm-upload`, `delete-file`, `cleanup-expired-uploads` (Cron), `reserve_upload_quota()`, `user_files`, Cloudflare R2 |
| **Profile & Reminders** | User summary, real stats (Saved, Liked, Sessions Done), Edit Name modal, Upcoming Sessions modal, Saved Library preview, Sign Out | Profile tab → Edit Name / Reminders / Hub links / Sign Out | `profiles`, `user_actions`, `study_schedule_items`, `user_files` |
| **Admin Console** | Live platform metrics, top liked content, recent learners (**not worked on / untested**; hidden for non-admins) | Tab hidden unless `profiles.role = 'admin'`; renders access-denied card otherwise | `is_admin()` helper + admin SELECT policies on `profiles`, `user_actions`, `user_files` |

---

## 4. Tech Stack

| Layer | Tool / Package | Version (`package.json` / live) | Purpose |
| --- | --- | --- | --- |
| Mobile & Web Framework | `expo` | `~57.0.34` | Cross-platform runtime & build tooling |
| Navigation | `expo-router` | `~57.0.32` | File-based routing (stack + floating tab bar) |
| UI Runtime | `react` / `react-native` | `19.2.3` / `0.86.3` | Component rendering on Android, iOS, Web |
| Language | `typescript` | `~6.0.3` | Strict static type checking (root excludes `supabase/functions`) |
| Styling | `nativewind` / `tailwindcss` | `^4.2.6` / `^3.4.19` | Utility styling (**Tailwind v3**, Soft Modern Bento UI) |
| State Management | `zustand` | `^5.0.14` | Auth and Feed stores (`useAuthStore`, `useFeedStore`) |
| Lists & Animations | `@shopify/flash-list` / `react-native-reanimated` | `2.0.2` / `4.5.1` | Fast feed scrolling & press/heart animations (`react-native-worklets 0.10.1`) |
| Icons & Rendering | `lucide-react-native` / `react-native-markdown-display` / `expo-linear-gradient` / `expo-blur` | `^1.24.0` / `^7.0.2` / `~57.0.2` / `~57.0.3` | Icons, AI Tutor Markdown, pastel bento cards |
| Native Modules | `expo-secure-store`, `@react-native-async-storage/async-storage`, `expo-auth-session`, `expo-web-browser`, `expo-document-picker`, `expo-image-picker`, `expo-linking` | `~57.0.4`, `^2.2.0`, `~57.0.17`, `~57.0.3`, `~57.0.3`, `~57.0.22`, `~57.0.14` | Session storage, PKCE OAuth, media/file pickers, deep links |
| Backend Platform | Supabase (`@supabase/supabase-js`) / PostgreSQL | `^2.110.2` / PG `17.11` | Auth, DB, RLS, Realtime, Storage, Deno Edge Functions, Cron/Vault |
| Cloud Object Storage | Cloudflare R2 (via `aws4fetch` in Edge Functions) | S3-compatible API | Private user file vault (`5 GB` quota) |
| AI Providers | Google Gemini + Groq | `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `openai/gpt-oss-20b` | AI tutor, study planner, fail-closed moderation |
| External Data APIs | YouTube Data API v3, NewsAPI, arXiv API | REST / Atom XML | Scheduled ingestion & live paper search |
| Testing & Patching | `jest` / `jest-expo` / `patch-package` | `^29.7.0` / `~57.0.6` / `^8.0.0` | Unit tests + `react-native-css-interop+0.2.6.patch` |
| Cloud Builds | Expo EAS (`eas.json`) | CLI `>= 21.0.1` | `development`, `preview`, and `production` app builds |

---

## 5. Database Schema

### Tables & Relationships

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "id"
    PROFILES ||--o{ INTERESTS : "user_id"
    PROFILES ||--o{ FOLLOWED_CHANNELS : "user_id"
    PROFILES ||--o{ USER_ACTIONS : "user_id"
    CONTENT_ITEMS ||--o{ USER_ACTIONS : "content_id"
    PROFILES ||--o| FEED_CACHE : "user_id"
    PROFILES ||--o{ CHAT_HISTORY : "user_id"
    CHAT_ROOMS ||--o{ CHAT_MESSAGES : "room_id"
    PROFILES ||--o{ CHAT_MESSAGES : "sender_id"
    PROFILES ||--o{ USER_FILES : "user_id"
    PROFILES ||--o{ STUDY_SCHEDULE_ITEMS : "user_id"
    PROFILES ||--o{ MODERATION_LOG : "user_id"

    PROFILES {
        uuid id PK
        text full_name
        text avatar_url
        text role
        timestamptz created_at
    }
    INTERESTS {
        uuid id PK
        uuid user_id FK
        text topic
    }
    FOLLOWED_CHANNELS {
        uuid id PK
        uuid user_id FK
        text channel_id
        text channel_name
        int priority
    }
    CONTENT_ITEMS {
        uuid id PK
        text source
        text external_id
        text title
        text channel_id
        timestamptz published_at
        tsvector search_vector
    }
    USER_ACTIONS {
        uuid id PK
        uuid user_id FK
        uuid content_id FK
        text action
    }
    FEED_CACHE {
        uuid user_id PK
        jsonb payload
        timestamptz generated_at
    }
    CHAT_HISTORY {
        uuid id PK
        uuid user_id FK
        text role
        text content
    }
    CHAT_ROOMS {
        uuid id PK
        text name
        text description
        boolean is_global
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid room_id FK
        uuid sender_id FK
        text content
        text attachment_url
        text attachment_type
        text status
    }
    USER_FILES {
        uuid id PK
        uuid user_id FK
        text r2_key
        text file_name
        bigint file_size_bytes
        text file_type
        text status
        timestamptz expires_at
    }
    STUDY_SCHEDULE_ITEMS {
        uuid id PK
        uuid user_id FK
        text title
        text topic
        date scheduled_date
        int duration_minutes
        boolean completed
        text source
    }
    MODERATION_LOG {
        uuid id PK
        uuid user_id FK
        text content_type
        text verdict
        text model_name
        int latency_ms
    }
    INGESTION_RUNS {
        uuid id PK
        text source
        timestamptz started_at
        timestamptz finished_at
        int rows
        text error
        jsonb metadata
    }
```

### View & Storage Buckets
- **View `public.public_profiles`:** Exposes only `id`, `full_name`, `avatar_url` for Community Chat sender display. `SELECT` granted only to `authenticated` and `service_role`.
- **Private Storage Buckets (`public = false`):** `chat-pending` (user uploads to `<user_id>/...` before moderation) and `chat-attachments` (moderated files, read via signed URLs).
- **Realtime Publication (`supabase_realtime`):** `public.chat_messages`.

### RLS Summary (All 13 Public Tables Have RLS Enabled)
- **User-owned (`auth.uid() = user_id`):** `interests`, `followed_channels`, `user_actions`, `chat_history`, `user_files`, `study_schedule_items`.
- **Profiles (`profiles`):** Users can `SELECT`/`UPDATE` only `auth.uid() = id`; admins can `SELECT` all via `public.is_admin()`.
- **Shared authenticated read:** `content_items`, `chat_rooms`, `chat_messages` (`status = 'visible'` only — **no client INSERT/UPDATE/DELETE**).
- **User read / server write:** `feed_cache` (`SELECT` where `auth.uid() = user_id`; writes by `service_role` only).
- **Server-only (`service_role`):** `moderation_log`, `ingestion_runs` (no client policies; direct privileges revoked from `public`, `anon`, `authenticated`).
- **Admin SELECT policies:** `profiles`, `user_actions`, `user_files` (via `public.is_admin()`). Currently **0 admin profiles** exist live.

### Functions (`SECURITY DEFINER`) & Triggers
| Function | Trigger / Caller | Purpose |
| --- | --- | --- |
| `public.handle_new_user()` | `auth.users.on_auth_user_created` | Creates a `profiles` row when a user signs up |
| `public.protect_profile_role()` | `profiles.tr_protect_profile_role` | Blocks non-`service_role` updates to `profiles.role` |
| `public.invalidate_user_feed_cache()` | `interests.tr_invalidate_feed_cache_interests`, `followed_channels.tr_invalidate_feed_cache_channels` | Deletes caller's `feed_cache` row on topic/channel edits |
| `public.reserve_upload_quota()` | Called by `get-upload-url` | Uses `pg_advisory_xact_lock` + caller ownership check (`auth.uid() = p_user_id` or `service_role`) to prevent quota race conditions |
| `public.is_admin()` | Admin RLS policies | Checks `role = 'admin'` for `auth.uid()` safely |

### Indexes
- `0001`: `idx_content_items_published_at`, `idx_user_actions_user_id`, `idx_chat_history_user_id`
- `0007`: `idx_content_items_search_vector` (GIN on generated `tsvector` of `title || ' ' || description`)
- `0009`: `idx_ingestion_runs_started_at`
- `0010`: `idx_content_items_channel_published` (partial, `channel_id IS NOT NULL`), `idx_chat_messages_room_visible_keyset` (partial, `status = 'visible'` for Sort-free `(created_at DESC, id DESC)` keyset pages)

### Migrations (`supabase/migrations/` — All 10 Recorded Live)
| File | Summary |
| --- | --- |
| `0001_init.sql` | Core tables (`profiles`, `interests`, `followed_channels`, `content_items`, `user_actions`, `feed_cache`, `chat_history`), RLS, `handle_new_user()`, base indexes |
| `0002_core_schema_and_policies.sql` | `chat_rooms`, `chat_messages` (+ Realtime), `user_files` reconciliation (`status`, `expires_at`, `file_type NOT NULL`), `study_schedule_items` duration check (`20..90`), storage buckets & policies |
| `0003_profiles_role_protection.sql` | Role-escalation protection trigger `tr_protect_profile_role` |
| `0004_atomic_quota_reservation.sql` | Atomic `reserve_upload_quota()` RPC with ownership check |
| `0005_moderation_log.sql` | Tamper-proof `moderation_log` table (`service_role` only) |
| `0006_feed_invalidation_triggers.sql` | Triggers clearing `feed_cache` on `interests` / `followed_channels` changes |
| `0007_schema_fixes_and_seed.sql` | `search_vector` + GIN index, conditional global room seed, `is_admin()` + 3 admin SELECT policies |
| `0008_public_profiles_view.sql` | Read-only `public.public_profiles` view exposing `id, full_name, avatar_url` |
| `0009_fix_public_profiles_and_ingestion_runs.sql` | Locks `public_profiles` to `SELECT` only; adds `ingestion_runs` (`service_role` only) |
| `0010_part1b_indexes.sql` | Adds `idx_content_items_channel_published` and `idx_chat_messages_room_visible_keyset` |

---

## 6. Fallbacks and Error Handling

| Failure Scenario | What Happens | Status |
| --- | --- | --- |
| `gemini-3.8-flash` returns `503` / timeout / empty in `ai-tutor-chat` | Automatically falls back to Groq `openai/gpt-oss-20b` (`15s` timeout each); ignores Gemini `thought` parts | **Verified live** (`openai/gpt-oss-20b` answered) |
| `gemini-3.8-flash` fails or returns 0 valid items in `generate-study-plan` | Falls back to Groq `openai/gpt-oss-20b` with the **same strict validator**; drops invalid rows and never invents defaults; returns `502` if 0 valid rows remain | **Verified live** (`openai/gpt-oss-20b`, 6 valid rows) |
| Gemini moderation timeout / `429` / `5xx` in `send-chat-message` | Uses `gemini-3.5-flash-lite` with `20s` timeout and **at most 1 retry** (`400 ms` delay); client timeout is `95s` (`> ~90s` server worst case). If still failing, **rejects message (fail-closed)** and deletes pending upload | **Verified live** (685–1,464 ms, 0 timeouts) |
| Encrypted, scanned, unsupported-filter, or bomb PDF in chat | Rejected **fail-closed** (`10 MB` FlateDecode streaming cap); pending upload removed | **Implemented** (text PDF verified live) |
| Malformed non-JSON or missing moderation verdict | Rejected **fail-closed**; never inserted into `chat_messages` | **Implemented** |
| One external source fails in `ingest-content` | Runs `youtube_channels`, `youtube_topics`, and `news` via `Promise.allSettled` with `12s` timeouts; errors logged in `ingestion_runs`; other sources still succeed | **Implemented** (live run had 0 errors; simulated failure not run) |
| Error during `feed-rank` ranking | Serves older `feed_cache` row with `stale: true` instead of breaking the screen | **Implemented** (not simulated live) |
| New user or newly added topic has `< 10` matches in `feed-rank` | Falls back from GIN `to_tsquery` to `ILIKE`, then supplements with recent `content_items` | **Implemented** |
| `search-content` GIN query returns 0 rows or arXiv fails | Falls back to `ilike` on `title`/`description`; arXiv errors return `[]` so catalog results still display | **Implemented** (note: arXiv `fetch` has no timeout yet) |
| R2 upload size or magic-byte mismatch in `confirm-upload` | Deletes mismatched object from R2 and rejects confirmation; `cleanup-expired-uploads` clears abandoned `pending` rows daily | **Implemented** |
| Out-of-order search / channel search responses | `requestIdRef` guard discards stale results | **Implemented** |
| Unhandled React rendering error | Root `<ErrorBoundary>` displays a recovery card with **Try Again** | **Implemented** |
| Invalid `YYYY-MM-DD` timezone shift in Study Schedule | `parseLocalDate()` / `formatLocalDateKey()` prevent UTC midnight date shifting | **Implemented** |

---

## 7. Security

| Issue Found | Fix Applied | How Verified |
| --- | --- | --- |
| Missing `tr_protect_profile_role` allowed any signed-in user to set `profiles.role = 'admin'` | Applied `0003_profiles_role_protection.sql` (`BEFORE UPDATE` trigger blocking non-`service_role` role changes) | Verified live in Phase 0 Step 3 & Step 6 (`T1`); **0** admin profiles exist |
| `reserve_upload_quota()` (`SECURITY DEFINER`) did not verify `auth.uid() = p_user_id` | Added ownership guard in `0004` (`auth.uid() IS DISTINCT FROM p_user_id AND auth.role() <> 'service_role'`) | Verified in Docker PG 17 rehearsal (`T6a`/`T6b`) and live `T6` |
| `public.public_profiles` view inherited default privileges allowing `authenticated` `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE`, bypassing `profiles` RLS | `0009` revoked all privileges and granted `SELECT` only to `authenticated` and `service_role` | Verified live: `UPDATE`/`DELETE` blocked with `42501`; `anon` blocked (`42501`) |
| Client could potentially write directly into `chat_messages` or tamper with audit tables | RLS blocks all client writes to `chat_messages`; `moderation_log` and `ingestion_runs` are `service_role` only with privileges revoked | Verified live: `chat_messages` INSERT (`42501`), `ingestion_runs` SELECT/INSERT (`42501`) |
| `send-chat-message` moderation timeouts caused failed sends | Switched to `gemini-3.5-flash-lite` (`20s` timeout, max `1` retry, client `95s`), skipped `thought` parts, kept fail-closed validation, XML escaping, and magic-byte + `10 MB` bomb checks | Verified live: normal text/PNG/PDF `CLEAN`, abusive text `REJECT` |
| Service-role workers exposed to unauthenticated callers | `ingest-content` and `cleanup-expired-uploads` require constant-time `Bearer <SUPABASE_SERVICE_ROLE_KEY>`; Vault stores Cron secrets | Verified live: anon POST returns HTTP `401` on `feed-rank`, `search-content`, `ingest-content`, `cleanup-expired-uploads` |
| Prompt injection & unsafe external links | `escapeXml()` wraps user text sent to Gemini/Groq; `openSafeUrl()` allows only `http:` / `https:` URLs | Code review across all AI Edge Functions and `src/lib/url.ts` |
| Earlier `DATABASE_URL` accidental print (Phase 0 Step 1) & server keys in `.env.local` | Parser replaced to never echo URLs; user updated DB password; flagged remaining cleanup (`.env.phase0.local`, `alphadex-phase0` token, removing server keys from `.env.local`) | Tracked as user cleanup action before final sharing |

---

## 8. Deployment

### Environments
- **Local Development:** Windows + Node/npm (`npm install --legacy-peer-deps` required for React 19 / RN 0.86 peer deps) + Expo Go / dev client (`npx expo start -c`). Client reads only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from `.env.local`.
- **Hosted Backend (Production):** Supabase project `bluhvwsfpomsnvwgliir` (`Alphadex`, PostgreSQL `17.11`) + Cloudflare R2 bucket.
- **Mobile Builds (EAS):** Owner `alphadexs-team`, Project ID `9e70f1ce-72be-4696-8386-fe25d573f9c8`, Android package `com.alphalive.alphadex`, URL scheme `alphadex://`.

### Edge Functions (11 Deployed)
| Function | Auth Gate | Required Secrets (Names Only) |
| --- | --- | --- |
| `feed-rank` | User JWT | Auto-injected Supabase keys only (DB-only) |
| `ingest-content` | `service_role` bearer only (`--no-verify-jwt`) | `YOUTUBE_API_KEY`, `NEWSAPI_KEY` |
| `search-content` | User JWT | Auto-injected Supabase keys only (DB + public arXiv) |
| `search-channels` | User JWT | `YOUTUBE_API_KEY` |
| `ai-tutor-chat` | User JWT | `GEMINI_API_KEY`, `GROQ_API_KEY` |
| `send-chat-message` | User JWT | `GEMINI_API_KEY` |
| `generate-study-plan` | User JWT | `GEMINI_API_KEY`, `GROQ_API_KEY` |
| `get-upload-url` | User JWT | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` |
| `confirm-upload` | User JWT | `R2_*` |
| `delete-file` | User JWT | `R2_*` |
| `cleanup-expired-uploads` | `service_role` bearer only | `R2_*` |

### Secret Names Configured on Supabase (No Values Shown)
`GEMINI_API_KEY`, `GROQ_API_KEY`, `NEWSAPI_KEY`, `YOUTUBE_API_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` (plus auto-injected `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`).

### Scheduled Jobs (Supabase Cron + Vault)
Template: [`supabase/cron_setup.sql`](file:///d:/alphadex-V2/supabase/cron_setup.sql) (Vault secret names: `project_url`, `service_role_key`).
- `alphadex-ingest-content`: `0 */6 * * *` (every 6 hours — 4 runs/day)
- `alphadex-cleanup-expired-uploads`: `15 3 * * *` (daily at `03:15 UTC`)

### EAS Build Commands
```powershell
npx eas-cli@latest build --profile development --platform all
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform all
```

### Rollback Plan
- **`feed-rank`:** Restore gitignored `backups/phase1_rollback/feed-rank_index.ts` over `supabase/functions/feed-rank/index.ts` and redeploy.
- **Phase 0 DB data backup:** Stored in gitignored `backups/phase0_2026-12-22T16-08-30/` (5 non-empty files, `1,822` pre-migration `public` rows; excludes `auth.*` users/passwords, Storage/R2 file blobs, Edge Function secrets, Vault secrets, and Cron jobs).
- **`0010` indexes:** `DROP INDEX IF EXISTS idx_content_items_channel_published, idx_chat_messages_room_visible_keyset;`
- **Cron jobs:** `SELECT cron.unschedule('alphadex-ingest-content');` / `SELECT cron.unschedule('alphadex-cleanup-expired-uploads');`

---

## 9. Test Cases

> Automated, DB, and live Edge Function tests are from recorded runs (2026-12-22 to 2026-12-23). Manual UI tests reflect **user-confirmed Android results only**; Admin Panel, iOS, and Web are marked **Not run**.

| ID | Feature | Steps | Expected | Actual | Result |
| --- | --- | --- | --- | --- | --- |
| TC-01 | TypeScript check | Run `npx tsc --noEmit` | 0 errors | Exited `0` (0 errors) | **Pass** |
| TC-02 | Unit tests (scoring) | Run `npm test -- --watchAll=false` | All scoring & boundary tests pass | `15/15` passed (`src/features/feed/__tests__/scoring.test.ts`) | **Pass** |
| TC-03 | Role escalation guard (`0003`) | Update own `profiles.role` to `'admin'` as `authenticated` | Blocked by `tr_protect_profile_role` | Blocked locally (`T1`) and live | **Pass** |
| TC-04 | Private row isolation | Read/update/delete another user's private rows as `authenticated` | `0` rows visible, mutations blocked | Passed locally (`T3`/`T4`) and live (`T1`–`T6`) | **Pass** |
| TC-05 | Direct chat insert block | `INSERT` into `chat_messages` as `authenticated` | Blocked by RLS (`42501`) | Blocked (`42501`) locally (`T5`) and live | **Pass** |
| TC-06 | Quota RPC guard (`0004`) | Call `reserve_upload_quota` for another user's ID | Rejected; own reservation works | Blocked cross-user, own allowed (`T6a`/`T6b`) | **Pass** |
| TC-07 | `public_profiles` lockdown (`0009`) | Attempt `UPDATE`/`DELETE` on `public_profiles` as `authenticated`, `SELECT` as `anon` | All blocked (`42501`); `authenticated` `SELECT` works | `UPDATE`/`DELETE`/`anon` blocked (`42501`); `authenticated` reads 7 rows | **Pass** |
| TC-08 | `ingestion_runs` isolation (`0009`) | `SELECT`/`INSERT` on `ingestion_runs` as `authenticated` | Blocked (`42501`) | Blocked (`42501`) | **Pass** |
| TC-09 | Edge Function auth gates | POST with no JWT / anon key to `feed-rank`, `search-content`, `ingest-content`, `cleanup-expired-uploads` | HTTP `401` | All 4 returned HTTP `401` | **Pass** |
| TC-10 | Manual `ingest-content` run | Invoke with `service_role` key | Upserts without duplicates, logs `ingestion_runs` | `159` rows upserted in `10.8s`, `911` YT units, `0` errors, `0` duplicates | **Pass** |
| TC-11 | AI Tutor live test (`ai-tutor-chat`) | Send question with real user JWT | HTTP `200`, valid reply | HTTP `200`, `19,258 ms`, answered by Groq `openai/gpt-oss-20b` fallback (337 chars) | **Pass** |
| TC-12 | Study Plan live test (`generate-study-plan`) | Request 3-day plan with real user JWT | HTTP `200`, valid sessions (`20–90m`, valid dates) | HTTP `200`, `15,966 ms`, Groq `openai/gpt-oss-20b` fallback, 6 valid rows (`2026-12-23`–`25`, `30–60m`) | **Pass** |
| TC-13 | Chat normal text (`send-chat-message`) | Send clean study message | HTTP `200`, `success=true`, logged `CLEAN` | HTTP `200`, `3,889 ms`, `gemini-3.5-flash-lite` (`888 ms`), `CLEAN` | **Pass** |
| TC-14 | Chat abusive text (`send-chat-message`) | Send severe harassment/self-harm text | Rejected, `success=false`, logged `REJECT` | HTTP `200`, `1,536 ms`, `gemini-3.5-flash-lite` (`685 ms`), `REJECT` | **Pass** |
| TC-15 | Chat PNG image (`send-chat-message`) | Upload valid PNG to `chat-pending` and send | HTTP `200`, `success=true`, moved to `chat-attachments` | HTTP `200`, `4,683 ms`, `gemini-3.5-flash-lite` (`1,464 ms`), `CLEAN` | **Pass** |
| TC-16 | Chat small PDF (`send-chat-message`) | Upload readable text PDF to `chat-pending` and send | HTTP `200`, `success=true`, extracted text moderated | HTTP `200`, `4,709 ms`, `gemini-3.5-flash-lite` (`881 ms`), `CLEAN` | **Pass** |
| TC-17 | Sign-up & Interests onboarding (Android) | Register → select `>= 3` topics → enter Feed | Account created, redirected to Feed | Working (user-confirmed on Android) | **Pass** |
| TC-18 | Login, Google OAuth, Sign-out (Android) | Sign in / out on Android | Session starts and clears cleanly | Working (user-confirmed on Android) | **Pass** |
| TC-19 | Feed, Filters & Explain handoff (Android) | Scroll, refresh, filter, Like/Save, open link, tap **Explain** | Smooth feed, actions persist, Tutor receives prompt | Working (user-confirmed on Android) | **Pass** |
| TC-20 | Manage Interests & Channels (Android) | Search/follow YouTube channel, save topics | Changes saved and Feed refreshed | Working (user-confirmed on Android) | **Pass** |
| TC-21 | Unified Search UI (Android) | Search query, switch type pills, clear | Interleaved videos/news/papers | Working (user-confirmed on Android) | **Pass** |
| TC-22 | AI Study Guide UI (Android) | Send question, view Markdown | Reply renders cleanly | Working (user-confirmed on Android) | **Pass** |
| TC-23 | Community Chat UI (Android) | Send/receive messages, names, attachments | Realtime updates & sender names shown | Working (user-confirmed on Android; >30-row pagination not triggered live since only 4 messages existed) | **Pass** |
| TC-24 | Study Schedule UI (Android) | Generate AI plan, add/complete/delete manual session | Sessions save and update | Working (user-confirmed on Android) | **Pass** |
| TC-25 | Cloud Storage / R2 UI (Android) | Upload file, filter, delete file, check quota bar | File stored/deleted in R2, bar updates | Working (user-confirmed on Android) | **Pass** |
| TC-26 | Profile & Reminders modal (Android) | Edit `full_name`, open Upcoming Sessions modal | Changes persist, real sessions shown | Working (user-confirmed on Android) | **Pass** |
| TC-27 | Admin Console UI | Open Admin tab as admin / non-admin | Guarded for non-admin; metrics load for admin | Not worked on; `0` admin profiles exist live | **Not run** |
| TC-28 | Direct `gemini-3.8-flash` HTTP `200` | Call `gemini-3.8-flash` via Tutor/Study Plan | HTTP `200` from Gemini directly | Returned HTTP `503` (high demand); Groq fallback covered requests | **Not run** |
| TC-29 | Automatic Cron tick | Inspect `cron.job_run_details` after schedule window | Both jobs succeed automatically | Jobs active (`0 */6 * * *`, `15 3 * * *`); first automatic tick not yet checked | **Not run** |
| TC-30 | iOS & Web testing | Run full flow on iOS and Web | Cross-platform parity | Only tested on Android | **Not run** |

---

## 10. Performance Results, Limitations, Future Scope, and Conclusion

### Performance Results (Measured Live on `bluhvwsfpomsnvwgliir`)
- **Feed topic lookup (`Q1`, `EXPLAIN ANALYZE`):** `104.209 ms` (`Seq Scan`, 301 buffers) → **`0.369 ms`** (`Bitmap Index Scan` on `idx_content_items_search_vector`, 66 buffers) — **`282×` faster**.
- **Feed followed-channel lookup (`Q2`, `EXPLAIN ANALYZE`):** `0.907 ms` (`Seq Scan`, 268 buffers) → **`0.125 ms`** (`Index Scan` on `idx_content_items_channel_published`, 2 buffers) — **`7.3×` faster**.
- **Chat keyset page (`Q4`, `EXPLAIN ANALYZE`):** `1.744 ms` → **`0.087 ms`** (4 rows live; partial index avoids `Sort` as rows grow).
- **Scheduled ingestion cost:** `159` rows upserted in **`10.8s`** using **`911` YouTube quota units** and **`9` NewsAPI requests** (`1,980` total `content_items`, `0` duplicates). At 4 runs/day: **`~3,644` YT units/day (36% of 10,000)** and **`36` NewsAPI reqs/day (36% of 100)**.
- **Chat moderation latency (`gemini-3.5-flash-lite`):** `685–1,464 ms` per call (fixed prior `10s` timeout failures on `gemini-flash-latest`).

### Limitations
1. **Tested on Android only** — iOS and Web flows are not yet verified.
2. **Admin Console not built out / untested** — `0` admin profiles exist live.
3. **External AI availability** — `gemini-3.8-flash` returned HTTP `503` (high demand) during review prep, so Tutor and Study Plan relied on Groq fallback (`16–19s` total including the `15s` Gemini timeout/retry path).
4. **Rate limiting helper not wired** — `supabase/functions/_shared/rateLimit.ts` exists but is not yet enforced in Edge Functions.
5. **No file download URL endpoint** — users can upload, filter, and delete files in `my-storage.tsx`, but cannot yet download/preview stored R2 files via a `get-download-url` function.
6. **arXiv fetch timeout missing** — `searchArxiv()` in `search-content` has no `AbortController` timeout.
7. **Unverified first automatic Cron tick** and **>30-row live chat pagination** (only 4 messages exist live).
8. **Pending credential hygiene** — remove `.env.phase0.local`, revoke `alphadex-phase0` token, and remove server-only keys (`GEMINI_API_KEY`, `YOUTUBE_API_KEY`) from `.env.local`.

### Future Scope
- **Infrastructure scaling (AWS & Kubernetes):** If user traffic and ingestion scale beyond Supabase Edge/free-tier limits, migrate background ingestion workers, AI orchestration, and observability services to **AWS** (managed Postgres/ECS/EKS/S3) and **Kubernetes** with horizontal autoscaling, centralized secrets, and CI/CD pipelines.
- **App features:** Add `get-download-url` for R2 previews/downloads, wire distributed rate limiting (`_shared/rateLimit.ts` + Redis/Postgres), add Expo push notifications for `study_schedule_items`, add profile avatar uploads, and complete the Admin Console.
- **Testing & reliability:** Complete iOS & Web QA, add `AbortController` timeout to `searchArxiv()`, verify automatic `cron.job_run_details` runs, and add automated E2E tests.

### Conclusion
Alphadex v2 brings personalized feeds, unified search, AI tutoring, study planning, moderated realtime chat, and private cloud storage into one clean **Soft Modern Bento** mobile app. Across Phases 0–1 and the Gemini update, the database was secured with zero data loss (`1,822` original rows preserved, `0001`–`0010` tracked), ingestion was decoupled to a scheduled worker (`282×` faster topic queries), chat moderation timeouts were eliminated with `gemini-3.5-flash-lite`, and AI fallbacks were verified live before review.

---

## 11. Review Presentation Outline (12 Slides)

**Slide 1 — Alphadex v2: Personalized AI Learning Hub**
- One app for feeds, search, AI tutoring, study plans, chat, and files
- Built with Expo, React Native, TypeScript, and Supabase
- Version `1.0.0`, tested on Android, live PG `17.11` backend

**Slide 2 — Problem Statement & Objectives**
- Learners waste time switching across disconnected study tools
- v1 issues: global feed, API calls inside user requests, security gaps
- Goals: personalized ranking, safe AI features, secure R2 vault, fast DB

**Slide 3 — System Architecture**
- Show Mermaid architecture diagram from Section 2
- App talks to Supabase Auth, DB/Realtime, and 11 Edge Functions
- Direct presigned uploads to Cloudflare R2 (`5 GB` per user)
- Cron + Vault run ingestion and cleanup in the background

**Slide 4 — Core Features (Part 1: Discovery & Feed)**
- Personalized bento feed (`20`/page) with Like/Save, filters, and **Explain** handoff
- Manage Interests & YouTube channel search with instant cache invalidation
- Unified Search combining Postgres catalog + arXiv papers

**Slide 5 — Core Features (Part 2: AI, Chat & Storage)**
- AI Study Guide (Markdown, learner context, Groq fallback)
- Study Schedule (AI 3/7/14-day plans + manual CRUD, strict validation)
- Moderated Community Chat (realtime, text/image/PDF, keyset pagination)
- Cloudflare R2 Cloud Vault (atomic quota + magic-byte checks)

**Slide 6 — Tech Stack & UI Design System**
- Expo 57, RN 0.86, React 19, TypeScript 6, NativeWind 4 (Tailwind v3)
- Zustand, FlashList 2, Reanimated 4, Jest 29
- Soft Modern Bento UI: real data only, calm colors, explicit empty/error states

**Slide 7 — Database & Migrations (`0001`–`0010`)**
- Show ER diagram from Section 5
- 13 RLS-enabled tables, `public_profiles` view, 2 private buckets
- Triggers protect `profiles.role` and invalidate `feed_cache`
- Atomic `reserve_upload_quota()` RPC prevents quota races

**Slide 8 — Decoupled Data Pipeline & Performance**
- Moved YouTube/NewsAPI ingestion to `ingest-content` (Cron every 6h)
- `911` YT units/run (~36% of daily quota at 4 runs/day), `0` duplicates
- `feed-rank` is now DB-only with GIN `to_tsquery` + stale-cache fallback
- Q1 topic query: `104.2 ms → 0.37 ms` (**282× faster**); Q2: `7.3×` faster

**Slide 9 — AI Models, Fallbacks & Error Handling**
- Tutor & Study Plan: `gemini-3.8-flash` → Groq `openai/gpt-oss-20b`
- Study Plan strictly drops invalid items (never invents defaults)
- Moderation: `gemini-3.5-flash-lite` (`20s`, 1 retry, fail-closed, `95s` client)
- Fixed prior `10s` `"signal timed out"` errors (`685–1,464 ms` now)

**Slide 10 — Security Hardening**
- Blocked `profiles.role` privilege escalation (`0003`) — 0 admins live
- Closed `public_profiles` write exposure (`0009`) — `SELECT` only
- Blocked direct `chat_messages` writes & isolated audit logs (`service_role`)
- Verified `401` on anon requests, XML escaping, and PDF bomb protection

**Slide 11 — Testing Results**
- Automated: `tsc` 0 errors, Jest `15/15`, live RLS & auth gate tests passed
- Live AI/Chat: 6/6 passed (Groq fallback verified live; 4/4 moderation passed)
- Manual Android: core user flows confirmed working
- Not run: Admin Console, iOS, Web, direct `gemini-3.8-flash` `200`, first Cron tick

**Slide 12 — Limitations, Future Scope & Conclusion**
- Current gaps: Android-only test, Admin untested, R2 download endpoint, rate limiting
- Future scope: **AWS & Kubernetes** scaling, push notifications, iOS/Web QA
- Ready for review: secure DB, fast pipeline, verified fallbacks, zero data loss
