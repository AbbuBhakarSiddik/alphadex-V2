# CLAUDE.md

Guidance for Claude (and other coding agents) working in **Alphadex v2** — a cross-platform (iOS, Android, Web) personalized learning app built with **Expo + React Native + TypeScript + NativeWind + Supabase**.

---

## 1. Quick Commands

```bash
# Install dependencies (REQUIRED flag due to React 19 / RN 0.86 peer deps; runs patch-package)
npm install --legacy-peer-deps

# Start dev server (always pass -c after env or Tailwind/Babel changes)
npx expo start -c
npx expo start --android
npx expo start --ios
npx expo start --web

# Verification (run before finishing any task)
npx tsc --noEmit
npm test -- --watchAll=false

# Supabase CLI (Edge Functions & DB)
supabase login
supabase link --project-ref bluhvwsfpomsnvwgliir
supabase db push
supabase functions deploy <function-name>
```

> **Note:** `PROJECT_STATUS.md` and `README.md` are outdated snapshots from earlier phases. Treat the source tree, `supabase/migrations/`, `supabase/functions/`, and this `CLAUDE.md` as the source of truth.

---

## 2. Tech Stack & Version Quirks

| Layer | Technology | Version / Notes |
| --- | --- | --- |
| Framework | Expo + Expo Router | `~57.0.32` / `~57.0.30` (file-based routing) |
| Runtime | React / React Native | `19.2.3` / `0.86.3` |
| Language | TypeScript (strict) | `~6.0.3` (`supabase/functions` excluded from root `tsconfig.json`) |
| Styling | NativeWind + Tailwind CSS | `^4.2.6` / `^3.4.19` (**Tailwind v3 — NOT v4**) |
| State | Zustand | `^5.0.14` |
| Lists | `@shopify/flash-list` | `2.0.2` (v2 — do **not** use deprecated `estimatedItemSize`) |
| Animations | `react-native-reanimated` | `4.5.1` (`react-native-worklets` `0.10.1`) |
| Icons | `lucide-react-native` | `^1.24.0` (do **not** pass `className` to icons; wrap in `<View>`) |
| Backend | Supabase (Postgres + Auth + Storage + Realtime + Deno Edge Functions) | `@supabase/supabase-js` `^2.110.2` |
| Object Storage | Cloudflare R2 (presigned S3 PUT URLs via `aws4fetch`) | 5 GB user quota, 100 MB per-file limit |
| Testing | Jest + `jest-expo` | Pinned to Jest `29.7.0` (Jest 30 breaks `jest-expo`) |
| Patches | `patch-package` | `patches/react-native-css-interop+0.2.6.patch` auto-applies on `postinstall` |

**App Identifiers (`app.json` / `eas.json`)**
- Name / Slug: `alphadex` (`1.0.0`)
- URL Scheme: `alphadex://` (deep-link callback: `alphadex://auth-callback`)
- Android Package: `com.alphalive.alphadex` (`softwareKeyboardLayoutMode: "resize"`)
- EAS Owner / Project ID: `alphadexs-team` / `9e70f1ce-72be-4696-8386-fe25d573f9c8`
- Orientation: `portrait`, `userInterfaceStyle: "light"`

---

## 3. Repository Architecture

```text
app/                              # Expo Router screens (thin UI layer)
├── _layout.tsx                   # Root Stack, ErrorBoundary, AuthListener, useProtectedRoute
├── index.tsx                     # Redirects to /(tabs)/feed or /(auth)/landing
├── auth-callback.tsx             # Handles OAuth PKCE code & password-reset deep links
├── manage-interests.tsx          # Edit study topics + search/follow YouTube channels
├── my-storage.tsx                # Cloudflare R2 file vault (upload, filter, delete)
├── study-schedule.tsx            # AI study plan generator + manual session CRUD
├── (auth)/
│   ├── landing.tsx               # Welcome showcase
│   ├── login.tsx                 # Email/password, Google OAuth, password reset
│   ├── register.tsx              # Sign-up (sets onboardingRequired flag before auth)
│   └── interests.tsx             # Step 2 onboarding (pick >= 3 topics)
└── (tabs)/
    ├── _layout.tsx               # Absolute floating bottom tab bar (Admin hidden unless admin)
    ├── feed.tsx                  # Real schedule bento header + ranked content stream
    ├── search.tsx                # Unified catalog + arXiv search with type filters
    ├── assistant.tsx             # AI Study Guide (Markdown chat, receives "Explain" prompts)
    ├── global-chat.tsx           # Realtime moderated community room (text, images, PDFs)
    ├── profile.tsx               # User profile, Edit Name modal, Reminders modal, Hub links
    └── admin.tsx                 # Live DB Admin Console (hidden & guarded for non-admins)

src/
├── lib/
│   ├── env.ts                    # Typed access to EXPO_PUBLIC_* (never read process.env elsewhere)
│   ├── supabase.ts               # Cross-platform client (chunked SecureStore on native, AsyncStorage on web, PKCE)
│   ├── functions.ts              # invokeEdgeFunction<T>() — extracts JSON error `reason`/`error`
│   └── url.ts                    # isSafeHttpUrl(), openSafeUrl(), getContentItemUrl()
├── features/                     # Feature-first business logic (api / store / hooks / types)
│   ├── auth/                     # Session, profile, PKCE Google OAuth, resetPassword, onboarding flag
│   ├── feed/                     # Feed fetch, optimistic like/save, hideItem, pendingTutorPrompt, scoring.ts
│   ├── search/                   # Debounced + immediate search with requestId race-condition guard
│   ├── assistant/                # Chat history + send/retry (prevents duplicate user bubbles)
│   ├── chat/                     # Community chat messages, realtime INSERT/UPDATE/DELETE, signed URLs
│   ├── interests/                # topics.ts (canonical IDs/labels/keywords), safe diff upsert/delete, channel search
│   ├── schedule/                 # Local YYYY-MM-DD date parsing, optimistic CRUD, AI plan invocation
│   ├── storage/                  # MIME normalization, 100 MB cap, R2 presigned PUT + confirm + delete
│   └── admin/                    # Live head-count metrics, top liked content, recent profiles
├── components/
│   ├── ui/                       # AuroraBackground, BentoCard, Button, Chip, ErrorBoundary, ScreenHeader, TextField, GlassCard, GradientButton
│   ├── layout/                   # ContentCard, SearchResultCard, SourceBadge, StatCard
│   └── animations/               # AnimatedPressable, LikeHeartButton
└── theme/                        # colors.ts, bento.ts, shadows.ts, index.ts

supabase/
├── migrations/                   # 0001 through 0007 (PostgreSQL schema, RLS, triggers, RPCs, seeds)
└── functions/                    # 10 Deno Edge Functions + _shared/{cors,rateLimit}.ts
```

**Convention:** Screens in `app/` stay thin and call hooks in `src/features/<domain>/hooks.ts`. All Edge Function calls go through `invokeEdgeFunction<T>()` in `src/lib/functions.ts`. All external links go through `openSafeUrl()` in `src/lib/url.ts`.

---

## 4. Core Application Flows

### Auth, PKCE & Route Protection
1. `app/_layout.tsx` runs `useAuthListener()` and `useProtectedRoute()` inside `<ErrorBoundary>`.
2. While `isLoading` is true, a centered logo splash renders so protected screens never flash.
3. Unauthenticated users are redirected to `/(auth)/landing`, **except** `auth-callback` (whitelisted for OAuth/reset redirects).
4. **Registration onboarding:** `register.tsx` calls `setOnboardingRequired(true)` *before* `signUp({ email, password, fullName })`.
   - If Supabase returns a `session` immediately, `useProtectedRoute()` allows the user to stay on `/(auth)/interests` until they save >= 3 topics (which sets `needsRefresh = true` and clears `onboardingRequired = false`).
   - If email confirmation is enabled (`!data.session`), it resets the flag and directs the user to confirm their email and sign in.
5. **Google OAuth:** Uses `expo-web-browser` + `Linking.createURL("auth-callback", { scheme: "alphadex" })`. `completeAuthCallbackUrl()` exchanges PKCE `code` via `supabase.auth.exchangeCodeForSession(code)` (with implicit token fallback).
6. **Sign-out:** Resets both `useFeedStore` and `useAuthStore` so stale user items never leak across accounts.

### Feed Ingestion, Ranking & Filtering
1. `useFeed()` guards auto-loading with `hasLoaded` in `useFeedStore` and supports cached ranked-list pagination (`FEED_PAGE_SIZE = 20`, `loadMore()` via `offset`/`limit` on `feed-rank`).
2. **Ingestion (`ingest-content` Edge Function — scheduled):**
   - Restricted strictly to `Bearer <SUPABASE_SERVICE_ROLE_KEY>` (constant-time compare).
   - Scheduled via Supabase Cron (`pg_cron` + `pg_net` + Vault secrets `project_url` & `service_role_key`) every **6 hours** (`0 */6 * * *`, job `alphadex-ingest-content`).
   - Fetches each **distinct** `interests.topic` (cap `25`) and **distinct** `followed_channels.channel_id` (cap `50`) **once** with `12s` timeouts, expands short IDs via `TOPIC_QUERY_MAP`, filters Shorts (`<= 60s`), skips `[Removed]` news, upserts on `(source, external_id)`, and logs every source run to `public.ingestion_runs` (`service_role` only).
   - Also scheduled: `alphadex-cleanup-expired-uploads` daily at `03:15 UTC` (`15 3 * * *`).
3. **Ranking (`feed-rank` Edge Function — DB-only):**
   - Makes **zero external API calls**; reads strictly from `content_items`.
   - Checks `feed_cache` (30-minute TTL; bypassed by `forceRefresh: true`).
   - Uses existing GIN index `idx_content_items_search_vector` (`to_tsquery`) for topic lookup (`0.37ms` vs `104.2ms` `ILIKE` Seq Scan), with `ILIKE` fallback only if `< 10` candidates match.
   - Expands topic IDs when querying `content_items`; if matched candidates `< 10`, supplements with recent `content_items` so new users / newly added topics still get content.
   - Returns paginated slice `{ items, generated_at, total, offset, limit, hasMore, nextOffset }` over the cached ranked list.
   - Falls back to stale `feed_cache` (`stale: true`) on errors instead of failing the screen.
   - Ranks with deterministic scoring formula:
     `S = 40 * 0.5^(max(0, dt)/48) + 30F + 4P + 8M + 6E`
     (tie-break: `published_at DESC`, then `id ASC`).
   - Rollback copy of the pre-Phase-1 `feed-rank` lives in gitignored `backups/phase1_rollback/feed-rank_index.ts`.
   - **Important:** `src/features/feed/scoring.ts` and `supabase/functions/feed-rank/index.ts` intentionally duplicate the scoring function because Metro and Deno cannot share modules directly. **Always update both together.**
3. Client topic filter uses `matchesWordBoundary()` (Unicode-aware lookarounds) + `getTopicFilterKeywords()` from `src/features/interests/topics.ts` (so `"ai"` never matches `"chair"`).
4. **Explain handoff:** Tapping **Explain** on a `ContentCard` sets `pendingTutorPrompt` in `useFeedStore` and navigates to `/(tabs)/assistant`, which consumes and sends the prompt on focus.

### Unified Search
- `useSearch()` supports debounced typing (`450ms`), instant submit (`submitSearch`), `clearSearch`, and a `requestIdRef` guard against out-of-order responses.
- `search-content` Edge Function queries Postgres `content_items.search_vector` (`plain` english config) with an `ilike` fallback, fetches arXiv over HTTPS, and interleaves results (`youtube` / `news` / `paper`).

### AI Study Guide (`assistant.tsx`)
- `ai-tutor-chat` injects the learner's `interests`, recent liked/saved titles, and last 10 `chat_history` turns with XML delimiter escaping (`<learner_interests>`, `<recent_engagements>`, `<user_message>`).
- Provider chain: **Gemini (`gemini-3.8-flash`) primary → Groq (`openai/gpt-oss-20b`) fallback** (filters out `thought` parts when extracting Gemini replies).
- Prompt cap: `4,000` chars.
- `useTutorChat()` tracks `lastFailedRef` so `retry()` replaces the failed optimistic message instead of duplicating it.

### Community Chat (`global-chat.tsx`)
- Room ID is resolved dynamically via `fetchGlobalRoomId()` from `chat_rooms` (`is_global = true`, ordered by `created_at ASC`), so it works on both live (`69b957f2-7a66-4e80-a6c4-489f2433c4fa`) and fresh DB seeds.
- Uses **keyset pagination** (`(created_at, id)` cursor via `fetchMessagesPage()`, `CHAT_PAGE_SIZE = 30`) so realtime `INSERT`/`UPDATE`/`DELETE` never duplicate or skip messages.
- Sender display names/avatars are read from `public.public_profiles` (`id, full_name, avatar_url` only) so `public.profiles` RLS remains strictly locked to `auth.uid() = id`.
- Client **never** inserts directly into `chat_messages` (RLS blocks client writes).
- Text messages call `send-chat-message`. Attachments (images / PDFs, **max 3 MB**) upload to private bucket `chat-pending` under `<user_id>/...`, then `send-chat-message` validates magic bytes, runs strict JSON-schema Gemini Flash-Lite moderation (`gemini-3.5-flash-lite`, `20s` timeout, max `1` retry, client timeout `95s`), rejects encrypted/scanned/unsupported-filter PDFs **fail-closed**, protects FlateDecode inflation against decompression bombs (`10 MB` stream cap), logs decisions to `moderation_log`, and moves clean files to private bucket `chat-attachments`.
- Client keeps composer text and selected file until `res.success === true`.
- Realtime subscription handles `INSERT`, `UPDATE` (hiding moderated messages), and `DELETE`.

### Cloud Storage (`my-storage.tsx`)
- Quota: **5 GB total per user**, **100 MB per file**.
- Allowed MIME types: `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `text/plain`, `application/json`, `application/zip`.
- 3-step upload:
  1. `get-upload-url` reserves quota atomically via `reserve_upload_quota` RPC (`pg_advisory_xact_lock`) and returns a presigned R2 PUT URL scoped to `<user_id>/<uuid>-<name>`.
  2. Client PUTs file directly to R2 with matching `Content-Type`.
  3. `confirm-upload` verifies owner prefix, HEAD size match, and 16-byte magic signature (deleting mismatched objects) before marking row `status = 'confirmed'`.
- `cleanup-expired-uploads` (service-role only) purges expired `pending` reservations from R2 and Postgres.
- `delete-file` checks owner prefix, deletes from R2, and removes the DB row.

### Study Schedule (`study-schedule.tsx`)
- Always parse `YYYY-MM-DD` strings with `parseLocalDate()` / `formatLocalDateKey()` in `src/features/schedule/hooks.ts` — never `new Date("YYYY-MM-DD")`, which parses as UTC midnight and shifts dates in negative timezones.
- DB constraint: `duration_minutes` between `20` and `90`.
- `generate-study-plan` accepts `{ daysAhead: 1..14, goal?: string (max 500) }`, uses **Gemini (`gemini-3.8-flash`) primary → Groq (`openai/gpt-oss-20b`) fallback**, strictly validates every session (non-empty title ≤ 200, topic ≤ 100, valid calendar date in window, integer duration 20–90; drops invalid items instead of inventing defaults), caps output to `min(daysAhead * 2, 28)` rows, and inserts with the user-scoped client only if ≥ 1 valid row exists.

### Profile & Admin Console
- `profile.tsx` refreshes interests, schedule, and storage on `useFocusEffect` (so changes from stack screens reflect immediately) and provides working Edit Profile (`full_name`) and Upcoming Sessions modals.
- `admin.tsx` hides its tab (`href: null`) and renders an access-denied card for non-admins. Metrics are queried live via `src/features/admin/api.ts`; counts show `"—"` if RLS restricts a table.

---

## 5. Database Schema & Migrations

All migrations live in `supabase/migrations/`:

| File | Purpose |
| --- | --- |
| `0001_init.sql` | `profiles`, `interests`, `followed_channels`, `content_items`, `user_actions`, `feed_cache`, `chat_history`, RLS, `handle_new_user()` trigger, indexes |
| `0002_core_schema_and_policies.sql` | `chat_rooms`, `chat_messages` (+ Realtime publication), `user_files`, `study_schedule_items`, private storage buckets `chat-pending` & `chat-attachments` + RLS |
| `0003_profiles_role_protection.sql` | `tr_protect_profile_role` `BEFORE UPDATE` trigger blocking non-`service_role` changes to `profiles.role` |
| `0004_atomic_quota_reservation.sql` | `reserve_upload_quota()` RPC with transaction-level advisory lock to eliminate TOCTOU quota races |
| `0005_moderation_log.sql` | Tamper-proof `moderation_log` table (`service_role` only) |
| `0006_feed_invalidation_triggers.sql` | `SECURITY DEFINER` triggers clearing `feed_cache` on `interests` / `followed_channels` mutations |
| `0007_schema_fixes_and_seed.sql` | Idempotent `content_items.search_vector` + GIN index, seeds a global chat room only if none exists, adds `public.is_admin()` helper + admin SELECT policies |
| `0008_public_profiles_view.sql` | Read-only `public.public_profiles` view exposing only `id, full_name, avatar_url` to `authenticated` (keeps `public.profiles` RLS private) |
| `0009_fix_public_profiles_and_ingestion_runs.sql` | Locks `public.public_profiles` to `SELECT` only (`authenticated`/`service_role`); creates `public.ingestion_runs` (RLS on, `service_role` only) |
| `0010_part1b_indexes.sql` | Adds `idx_content_items_channel_published` and `idx_chat_messages_room_visible_keyset` (justified by `EXPLAIN ANALYZE`) |

### Known Schema Drift / Deployment Status
- **Verified live (`bluhvwsfpomsnvwgliir`, zero-row probes):**
  - `profiles` uses `full_name` (no `display_name`, `email`, or `updated_at`), matching `0001_init.sql` and app code.
  - `user_actions` uses `content_id` and `action` (no `content_item_id` or `action_type`), matching `0001_init.sql` and app code.
  - `followed_channels` has no `thumbnail_url` (matches `0001_init.sql`).
  - `eval/live_schema_dump.sql` is **out of date / inaccurate** on these columns — trust live DB dumps over it.
  - **Real drift found:** `user_files` is missing `status` and `expires_at` (required by `0004_atomic_quota_reservation.sql`, `confirm-upload`, and `cleanup-expired-uploads`), and `public.moderation_log` (`0005`) does not exist yet.
- **Unverified live (needs DB/CLI access):** exact constraints, indexes, RLS policies, `tr_protect_profile_role` status, admin profile IDs, and `storage.buckets` (`chat-pending` / `chat-attachments`).
- **`eval/FREEZE.md` note:** Earlier live testing on `bluhvwsfpomsnvwgliir` showed `tr_protect_profile_role` was missing. Apply/verify `0003` first after backing up.

---

## 6. Environment Variables & Secrets

### Client (`.env.local` — gitignored; template in `.env.example`)
Only public values prefixed with `EXPO_PUBLIC_` belong here. Always access via `src/lib/env.ts`.
```env
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

### Server (Supabase Edge Function Secrets — NEVER put in `.env.local` or client code)
Set via `supabase secrets set KEY=VALUE`:
- **Auto-injected by Supabase:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Feed & Search:** `YOUTUBE_API_KEY`, `NEWSAPI_KEY` (missing keys skip that source silently in `feed-rank`)
- **AI & Moderation:** `GEMINI_API_KEY`, `GROQ_API_KEY`
- **Cloudflare R2:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`

### Edge Functions Inventory (`supabase/functions/`)
| Function | Auth | Key Secrets |
| --- | --- | --- |
| `feed-rank` | User JWT | None (DB-only) |
| `ingest-content` | `Bearer $SUPABASE_SERVICE_ROLE_KEY` only | `YOUTUBE_API_KEY`, `NEWSAPI_KEY` |
| `search-content` | User JWT | None (DB + public arXiv HTTPS) |
| `search-channels` | User JWT | `YOUTUBE_API_KEY` |
| `ai-tutor-chat` | User JWT | `GEMINI_API_KEY`, `GROQ_API_KEY` |
| `send-chat-message` | User JWT | `GEMINI_API_KEY` |
| `generate-study-plan` | User JWT | `GEMINI_API_KEY`, `GROQ_API_KEY` |
| `get-upload-url` | User JWT | `R2_*` |
| `confirm-upload` | User JWT | `R2_*` |
| `delete-file` | User JWT | `R2_*` |
| `cleanup-expired-uploads` | `Bearer $SUPABASE_SERVICE_ROLE_KEY` only | `R2_*` |

After editing any Edge Function, deploy it with `supabase functions deploy <name>`.

---

## 7. Cross-Device Execution & UI Design System

**Design Language: Soft Modern Bento**
- Warm off-white canvas (`#F9F9FB`) with `<AuroraBackground>` pastel halos.
- Pure white cards (`#FFFFFF`) with `rounded-3xl`, crisp `border-slate-200/60`, and subtle elevation via `shadows.sm` (`src/theme/shadows.ts`).
- High-contrast ink (`#0F172A`), muted secondary (`#64748B`), accent indigo (`#4F46E5`), semantic emerald/amber/rose.
- Shared stack header: `<ScreenHeader title subtitle onBack />`.

**Cross-Platform Gotchas (MUST Follow)**
1. **Tailwind v3 only:** Do **not** use Tailwind v4 classes like `rounded-br-xs`/`rounded-bl-xs` (use `rounded-br-sm`/`rounded-bl-sm`). `shadow-xs` is custom-defined in `tailwind.config.js`, and cards prefer `shadows.*` styles for reliable iOS/Android elevation.
2. **No CSS pseudo-class variants on RN Views:** Avoid `first:`, `last:`, `even:`, `odd:` — use explicit index conditions (`idx < arr.length - 1`).
3. **No `className` on Lucide icons:** Wrap icons in a `<View className="...">` for spacing/layout.
4. **Absolute tab bar insets:** `app/(tabs)/_layout.tsx` uses `position: "absolute"` with height `56 + (insets.bottom || 8)`. Every tab screen must include bottom padding of at least `(insets.bottom || 8) + 78` (or `+ 58` for chat composers when keyboard is hidden).
5. **Keyboard handling:** Wrap forms and modals in `<KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>` with `keyboardShouldPersistTaps="handled"`.
6. **Monospace font:** Use `Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" })` (not `"Courier New"`).
7. **Storage & OAuth on Web:** `src/lib/supabase.ts` routes web sessions to `AsyncStorage` (`detectSessionInUrl: true`) and native sessions to chunked `SecureStore` (`detectSessionInUrl: false`). Keep platform guards when adding native-only modules (e.g., `expo-image-picker`, `expo-document-picker`, `expo-secure-store`).
8. **Zero fake data:** Never ship hardcoded streaks, XP, user emails, durations, or admin stats. Show honest empty states or `"—"` when real data is unavailable.

---

## 8. Security Guardrails (Do Not Weaken)

- Keep `tr_protect_profile_role` trigger intact — users must never modify `profiles.role`.
- Keep all Edge Functions JWT-authenticated (`cleanup-expired-uploads` restricted strictly to `SUPABASE_SERVICE_ROLE_KEY`).
- Keep `send-chat-message` **fail-closed**: unparseable/scanned/unsupported-filter PDFs and malformed non-JSON moderation verdicts must be rejected.
- Preserve the 10 MB streaming inflation cap in `extractPdfText()` (`send-chat-message`).
- Preserve `<user_id>/` owner-prefix enforcement on `chat-pending`, `get-upload-url`, `confirm-upload`, and `delete-file`.
- Keep XML delimiter escaping (`escapeXml()`) on all user-controlled text sent to Gemini/Groq prompts.
- Keep `openSafeUrl()` protocol validation (`http:` / `https:` only) for external links.

---

## 9. Deployment Checklist (All Devices)

1. **Supabase DB:** Verify column names match (`full_name` vs `display_name`, `user_actions`), then run `supabase db push` to apply `0002`–`0007`.
2. **Supabase Secrets:** Confirm all required secrets from Section 6 are configured.
3. **Edge Functions:** Deploy all 10 functions (especially `feed-rank` and `search-content` after recent updates).
4. **OAuth Redirects:** Ensure `alphadex://auth-callback` (and web origin) are allowlisted in **Supabase Auth → URL Configuration → Redirect URLs**.
5. **Client Env:** Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` for local dev and in EAS Secrets (`eas secret:create`) for cloud builds.
6. **EAS Builds:**
   ```bash
   eas build --profile development --platform all   # dev client
   eas build --profile preview --platform android     # internal APK
   eas build --profile production --platform all      # store builds
   ```
7. **Pre-release Checks:**
   - `npx tsc --noEmit` exits `0`.
   - `npm test -- --watchAll=false` passes all tests.
   - Smoke-test on physical Android/iOS + Web: sign-up → interests → feed refresh → open card → Explain in AI Tutor → search → community chat → schedule AI plan → storage upload/delete → profile edit → sign-out.
   - Note: OAuth PKCE physical-device callback and live R2 credentials still need end-to-end device verification.

---

## 10. Upgrading & Extending the App

- **Adding a new feature:** Create `src/features/<name>/{types,api,hooks}.ts` (+ optional `store.ts`), keep `app/` screen thin, reuse `ScreenHeader`/`AuroraBackground`/`BentoCard`/`Button`/`Chip`, and add unit tests under `src/features/<name>/__tests__/`.
- **Tuning feed ranking:** Edit **both** `src/features/feed/scoring.ts` and `supabase/functions/feed-rank/index.ts`, then update `src/features/feed/__tests__/scoring.test.ts` and redeploy `feed-rank`.
- **Adding a new topic:** Add it to `STUDY_TOPICS` + `extras` in `src/features/interests/topics.ts` and `TOPIC_QUERY_MAP` in `supabase/functions/feed-rank/index.ts`.
- **Adding a new Edge Function:** Put it under `supabase/functions/<name>/index.ts`, reuse `_shared/cors.ts`, verify the caller JWT via `userClient.auth.getUser()`, call it via `invokeEdgeFunction()` from the app, and deploy with `supabase functions deploy <name>`.
- **Suggested future upgrades:**
  - Add a `get-download-url` Edge Function so users can open/download files from `my-storage.tsx`.
  - Integrate `_shared/rateLimit.ts` (backed by Redis/Postgres) across AI and search Edge Functions.
  - Add pagination / cursor loading on `feed-rank` and `chat_messages`.
  - Add Expo push notifications for upcoming `study_schedule_items`.
  - Add avatar upload via Supabase Storage on `profile.tsx`.
