# Alphadex v2

A personalized, AI-assisted cross-platform learning hub built with **Expo + React Native + TypeScript + NativeWind + Supabase + Cloudflare R2**.

> **Tested platform:** Android (iOS and Web flows are not yet verified).  
> **Docs:** [`PROJECT_REPORT.md`](PROJECT_REPORT.md) · [`CLAUDE.md`](CLAUDE.md) · [`DESIGN.md`](DESIGN.md) · [`PHASE0_REPORT.md`](PHASE0_REPORT.md) · [`PHASE1_REPORT.md`](PHASE1_REPORT.md)

---

## Features

- **Auth & Onboarding:** Email/password sign-up & login, password reset, Google OAuth (PKCE deep link `alphadex://auth-callback`), and mandatory topic selection (`>= 3` topics).
- **Personalized Feed:** Paginated Soft Modern Bento feed (`20`/page) ranked per user with recency decay, followed channels, word-boundary topic filters, Like/Save, share, and an **Explain** handoff straight to the AI Study Guide.
- **Manage Interests & Channels:** Canonical topic picker and debounced YouTube channel search/follow; updates invalidate `feed_cache` automatically via DB triggers.
- **Unified Search:** Combines PostgreSQL full-text search (`tsvector` + GIN) with live arXiv research papers, interleaved so papers aren't buried below videos and news.
- **AI Study Guide:** Context-aware Markdown tutor chat (`ai-tutor-chat`) using learner interests, liked/saved titles, and last 10 turns with XML delimiter escaping. Uses **`gemini-3.8-flash`** primary with **Groq (`openai/gpt-oss-20b`)** fallback.
- **Community Chat:** Realtime global room with dynamic room lookup, sender names via read-only `public_profiles` view, keyset cursor pagination (`30`/page), and fail-closed **`gemini-3.5-flash-lite`** moderation for text, images, and readable PDFs (`<= 3 MB`, `10 MB` FlateDecode bomb cap).
- **Study Schedule:** AI-generated `3 / 7 / 14`-day study plans (`generate-study-plan`, `gemini-3.8-flash` → Groq fallback, strict validation with zero invented defaults) plus manual session CRUD (`20–90` min, local-date safe).
- **Cloud Storage Vault:** Private per-user **Cloudflare R2** storage (`5 GB` quota, `100 MB`/file) using presigned PUT URLs, atomic advisory-lock quota reservation (`reserve_upload_quota`), and magic-byte verification.
- **Profile & Reminders:** Real saved/liked/completed stats, Edit Name modal, Upcoming Sessions modal, and Saved Library preview.
- **Admin Console:** Tab is hidden and guarded unless `profiles.role = 'admin'` (currently `0` admin accounts live; Admin UI not yet exercised).

---

## Feed Ranking Formula

Implemented identically in `src/features/feed/scoring.ts` and `supabase/functions/feed-rank/index.ts`:

```text
S = 40 * 0.5^(max(0, dt) / 48) + 30F + 4P + 8M + 6E
```

- `dt`: age in hours (clamped at `>= 0` against future dates; 48-hour half-life)
- `F`: `1` if from a followed channel, else `0`
- `P`: channel priority (`1..5`) when followed
- `M`: count of distinct interest keywords matching title/description via Unicode word boundaries
- `E`: `1` if the user previously liked content from that channel
- **Tie-breaks:** `published_at DESC`, then `id ASC`. **Top Pick** badge appears when `score >= 58`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| App Framework | Expo `~57.0.34`, Expo Router `~57.0.32`, React Native `0.86.3`, React `19.2.3` |
| Language & Styling | TypeScript `~6.0.3` (strict), NativeWind `^4.2.6`, Tailwind CSS `^3.4.19` (v3) |
| State & Lists | Zustand `^5.0.14`, `@shopify/flash-list` `2.0.2`, Reanimated `4.5.1` |
| Backend | Supabase (PostgreSQL `17.11`, Auth, Storage, Realtime, 11 Deno Edge Functions, `pg_cron`/`pg_net` + Vault) |
| Object Storage | Cloudflare R2 (S3-compatible presigned PUT URLs) |
| AI Providers | Google Gemini (`gemini-3.8-flash`, `gemini-3.5-flash-lite`) + Groq fallback (`openai/gpt-oss-20b`) |
| Data APIs | YouTube Data API v3, NewsAPI, arXiv public Atom API |
| Testing | Jest `29.7.0` + `jest-expo` `~57.0.6` (pinned to Jest 29 for Expo SDK 57 compatibility) |

---

## Architecture & Repository Layout

```text
app/                  # Expo Router screens (auth, tabs, stack screens)
src/
├── components/       # Reusable UI, layout, and animation components
├── features/         # Feature modules (auth, feed, search, assistant, chat, interests, schedule, storage, admin)
├── lib/              # env.ts, supabase.ts, functions.ts, url.ts
└── theme/            # colors.ts, bento.ts, shadows.ts
supabase/
├── migrations/       # 0001 through 0010 (tables, RLS, triggers, RPCs, views, indexes)
├── functions/        # 11 Edge Functions + _shared/{cors,rateLimit}.ts
└── cron_setup.sql    # pg_cron + pg_net + Vault schedule template (no secrets)
```

### Edge Functions (11)
| Function | Auth | Purpose |
| --- | --- | --- |
| `feed-rank` | User JWT | DB-only personalized ranker with GIN `to_tsquery`, pagination & stale-cache fallback |
| `ingest-content` | `service_role` only | Scheduled YouTube/NewsAPI ingestion (`0 */6 * * *`), Shorts filter, logs to `ingestion_runs` |
| `search-content` | User JWT | Postgres full-text search + arXiv interleaving |
| `search-channels` | User JWT | YouTube channel search |
| `ai-tutor-chat` | User JWT | AI Study Guide (`gemini-3.8-flash` → Groq fallback) |
| `generate-study-plan` | User JWT | Study schedule generator (`gemini-3.8-flash` → Groq fallback, strict validation) |
| `send-chat-message` | User JWT | Fail-closed chat moderation (`gemini-3.5-flash-lite`, 20s timeout, max 1 retry) |
| `get-upload-url` | User JWT | Atomic quota reservation + presigned R2 PUT URL |
| `confirm-upload` | User JWT | HEAD size & magic-byte verification before marking file confirmed |
| `delete-file` | User JWT | Owner-checked R2 + DB deletion |
| `cleanup-expired-uploads` | `service_role` only | Daily cleanup (`15 3 * * *`) of expired pending reservations |

### Database Migrations (`0001`–`0010`)
All **13 public tables** enable Row Level Security (`profiles`, `interests`, `followed_channels`, `content_items`, `user_actions`, `feed_cache`, `chat_history`, `chat_rooms`, `chat_messages`, `user_files`, `study_schedule_items`, `moderation_log`, `ingestion_runs`), plus read-only view `public.public_profiles` (`SELECT` only) and private buckets `chat-pending` & `chat-attachments`.

Key performance wins (`EXPLAIN ANALYZE` on live DB):
- Feed topic lookup (`Q1`): **`104.2 ms → 0.37 ms` (`282×` faster)** via GIN `to_tsquery`.
- Followed channel lookup (`Q2`): **`0.91 ms → 0.13 ms` (`7.3×` faster)** via partial B-tree index.

---

## Local Setup

1. **Install dependencies** (`--legacy-peer-deps` is required for React 19 / RN 0.86; runs `patch-package`):
   ```bash
   npm install --legacy-peer-deps
   ```
2. **Configure client environment** — copy `.env.example` to `.env.local` and set only public `EXPO_PUBLIC_` values:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   ```
   > Never put server-only keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `YOUTUBE_API_KEY`, `NEWSAPI_KEY`, `R2_*`, `SUPABASE_SERVICE_ROLE_KEY`) in `.env.local` or client code.
3. **Database & Edge Functions (Supabase):**
   ```bash
   npx supabase@latest login
   npx supabase@latest link --project-ref <project-ref>
   npx supabase@latest db push
   npx supabase@latest secrets set GEMINI_API_KEY=... GROQ_API_KEY=... YOUTUBE_API_KEY=... NEWSAPI_KEY=... R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET_NAME=...
   npx supabase@latest functions deploy <function-name>
   ```
   For scheduled jobs, run [`supabase/cron_setup.sql`](supabase/cron_setup.sql) after creating Vault secrets `project_url` and `service_role_key`.
   Also allowlist `alphadex://auth-callback` under **Supabase Auth → URL Configuration → Redirect URLs**.
4. **Start the app:**
   ```bash
   npx expo start -c
   ```
   Press `a` for Android, `i` for iOS, `w` for Web, or scan the QR code with Expo Go.

---

## Verification & Builds

```bash
# Type-check & unit tests (15/15 scoring tests)
npx tsc --noEmit
npm test -- --watchAll=false

# Cloud builds via EAS (no global install needed)
npx eas-cli@latest build --profile development --platform all
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform all
```

---

## Current Limitations & Future Scope

- Tested on **Android only** (iOS and Web QA pending).
- **Admin Console** is not yet exercised (`0` admin accounts exist live).
- `get-download-url` (R2 file downloads/previews) and distributed rate limiting (`_shared/rateLimit.ts`) are not yet wired.
- `searchArxiv()` in `search-content` does not yet have an explicit fetch timeout.
- Future scaling options include migrating high-volume workers and services to **AWS** and **Kubernetes**.
