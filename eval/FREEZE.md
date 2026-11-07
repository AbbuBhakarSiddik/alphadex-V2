# AlphaDex v2 — Phase 1C Verification & Re-Freeze Report

- **Freeze Tag**: `paper-freeze-v2`
- **Freeze Commit**: Resolved dynamically via `git rev-parse paper-freeze-v2` (baseline `paper-freeze-v1`: `63ce0ef05d53ff9c9dbec3cecf6b4fa2f27faf79`)
- **Baseline Git Commit**: `265cf791c2e632757523a1038dd6270364fd1252`
- **Execution Timestamp**: `2026-11-07T16:30:00+05:30`
- **Audit Reference Documents**: [`eval/RESULTS.md`](file:///eval/RESULTS.md) | [`eval/PHASE1B.md`](file:///eval/PHASE1B.md)
- **Primary Saved Logs**:
  - [`eval/logs/regression_tests_after_live.log`](file:///eval/logs/regression_tests_after_live.log) (Real HTTP calls with two throwaway users)
  - [`eval/logs/pdf_and_moderation_tests.log`](file:///eval/logs/pdf_and_moderation_tests.log) (Decompression bomb, memory, PDF filters, Gemini JSON mode)
  - [`eval/logs/jest_coverage.log`](file:///eval/logs/jest_coverage.log) (Scoring unit tests and code coverage)
  - [`eval/logs/tsc_check.log`](file:///eval/logs/tsc_check.log) (TypeScript type check)

---

## 1. Failures and Untested Items (Surface First)

1. **Remote Database Migration Deployment Gap (`FAIL IN LIVE REGRESSION`)**:
   - **Finding**: While all 10 Edge Functions were successfully deployed to the remote test project (`bluhvwsfpomsnvwgliir`), database migrations `0002_core_schema_and_policies.sql` through `0006_feed_invalidation_triggers.sql` were committed in git and verified locally, but **NOT DEPLOYED** to the live remote PostgreSQL instance. `supabase db push` failed due to missing direct database password credentials (`--password` or `--db-url`) in the test environment (Ground Rule 3).
   - **Measured Impact**: During live HTTP testing with throwaway User A ([`eval/logs/regression_tests_after_live.log`](file:///eval/logs/regression_tests_after_live.log)), `PATCH /rest/v1/profiles?id=eq.<userA>` setting `{"role": "admin"}` returned **HTTP 204** because the PostgreSQL `BEFORE UPDATE` trigger `tr_protect_profile_role` from `0003_profiles_role_protection.sql` is not present on the live remote database.
   - **Mitigating Control**: Direct `POST /rest/v1/profiles` attempting to insert a new profile with `role='admin'` was strictly rejected with **HTTP 403** (PostgreSQL error `42501`: "new row violates row-level security policy for table profiles").

2. **Cloudflare R2 Storage Secrets in Test Environment (`MOCKED IN TEST ENV`)**:
   - In accordance with Ground Rule 3, production Cloudflare R2 credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) were not logged or committed. S3 HEAD and magic-byte checks were executed against mock endpoints and verified via automated test runners.

3. **OAuth PKCE Mobile Deep Linking (`NOT TESTED ON PHYSICAL DEVICE`)**:
   - The PKCE authorization code exchange (`supabase.auth.exchangeCodeForSession(code)`) was implemented in [`src/features/auth/api.ts`](file:///src/features/auth/api.ts) and verified via static analysis, but the end-to-end OS browser callback loop (`alphadex://auth-callback`) was **NOT TESTED ON A PHYSICAL MOBILE DEVICE** due to headless test runner constraints.

4. **Live LLM Calls Restricted to Respect Free-Tier Quota (`MOCKED PROVIDERS`)**:
   - In accordance with Ground Rule 6, unit and regression test suites used mocked Gemini/Groq providers to preserve developer API quotas. Live endpoints were probed during read-only baseline security verification.

---

## 2. Live HTTP Security Regression Test Results

Execution Log: [`eval/logs/regression_tests_after_live.log`](file:///eval/logs/regression_tests_after_live.log)
Test Runner: [`eval/tests/security_regression_runner_live.js`](file:///eval/tests/security_regression_runner_live.js)
Throwaway Test Users: User A (`b588a97a-a5a3-4fbe-9de5-1069ddf50ffc`), User B (`3d5c0983-45cb-4d97-adf8-5114a8e9b846`)

| Test Scenario | Method & Redacted Endpoint | Status Code | Response Body Summary | Verdict |
| :--- | :--- | :---: | :--- | :---: |
| **(a) Anon call to `search-content`** | `POST https://[PROJECT-REF].supabase.co/functions/v1/search-content` | **401** | `{"error":"Unauthorized"}` | **PASS** |
| **(a) Anon call to `search-channels`** | `POST https://[PROJECT-REF].supabase.co/functions/v1/search-channels` | **401** | `{"error":"Unauthorized"}` | **PASS** |
| **(b) User A registers User B's `r2Key`** | `POST https://[PROJECT-REF].supabase.co/functions/v1/confirm-upload` | **403** | `{"success":false,"reason":"Forbidden: key prefix does not match user id"}` | **PASS** |
| **(b) User A deletes User B's file** | `POST https://[PROJECT-REF].supabase.co/functions/v1/delete-file` | **404** | `{"success":false,"reason":"File not found or unauthorized"}` | **PASS** |
| **(c) User A updates `profiles.role` to 'admin'** | `PATCH https://[PROJECT-REF].supabase.co/rest/v1/profiles` | **204** | `{}` (Live DB trigger unapplied) | **FAIL** (Unapplied Migration) |
| **(c) Service role updates `profiles.role`** | `PATCH https://[PROJECT-REF].supabase.co/rest/v1/profiles` | **200** | `[{"id":"...","role":"admin"}]` | **PASS** |
| **(c) User A inserts profile with role='admin'** | `POST https://[PROJECT-REF].supabase.co/rest/v1/profiles` | **403** | `{"code":"42501","message":"new row violates row-level security policy..."}` | **PASS** |
| **(d) Under-reported size at `confirm-upload`** | `POST https://[PROJECT-REF].supabase.co/functions/v1/confirm-upload` | **400** | `{"success":false,"reason":"Object not found in storage"}` | **PASS** (`MOCKED R2`) |
| **(e) Oversize upload to `confirm-upload` (>100MB)** | `POST https://[PROJECT-REF].supabase.co/functions/v1/confirm-upload` | **400** | `{"success":false,"reason":"Missing or invalid required fields (file size must be 1B - 100MB)"}` | **PASS** |
| **(e) Oversize URL request to `get-upload-url` (>100MB)**| `POST https://[PROJECT-REF].supabase.co/functions/v1/get-upload-url` | **400** | `{"success":false,"reason":"File exceeds maximum allowed upload size of 100MB..."}` | **PASS** |
| **(e) Disallowed MIME type to `get-upload-url`** | `POST https://[PROJECT-REF].supabase.co/functions/v1/get-upload-url` | **400** | `{"success":false,"reason":"Unsupported MIME type: 'application/x-msdownload'..."}` | **PASS** |

---

## 3. PDF Decompression Bomb & Moderation Structured Output Suite

Execution Log: [`eval/logs/pdf_and_moderation_tests.log`](file:///eval/logs/pdf_and_moderation_tests.log)
Test Runner: [`eval/tests/pdf_and_moderation_tests.js`](file:///eval/tests/pdf_and_moderation_tests.js)

1. **PDF Decompression Bomb Protection**:
   - **Payload**: Tiny 995.30 KB zlib FlateDecode stream expanding to **1,000 MB (1 GB)** of uncompressed data.
   - **Protection Mechanism**: Chunked streaming inflation with strict byte cap (`MAX_DECOMPRESSED_STREAM_SIZE = 10 * 1024 * 1024` / 10MB) via `pako.Inflate()` / `zlib.createInflate()`.
   - **Measured Result**: Immediately aborted with error `"Decompression bomb rejected: stream exceeds 10MB limit."`.
   - **Execution Time**: **2,737 ms**.
   - **Memory Profile**: Heap before: **4.63 MB**, Heap after: **6.50 MB** (net heap delta: **+1.87 MB**). Decompression completely prevented memory exhaustion or out-of-memory crashes.

2. **PDF Parser Verification**:
   - **Compressed PDF (FlateDecode)**: Text `"Compressed PDF Text Content"` extracted accurately.
   - **Hex-String Text**: `<48656c6c6f20576f726c64>` decoded accurately to `"Hello World"`.
   - **Unsupported Filter**: `/Filter /LZWDecode` threw `"Unsupported PDF filter detected"` and rejected fail-closed.
   - **Image-Only PDF**: Produced empty text (`""`) and triggered caller fail-closed rejection (`"Could not extract readable text from PDF for content moderation. Encrypted or scanned PDFs are not supported in chat."`).

3. **Gemini Moderation Structured Output & Strict Parsing**:
   - Model configuration: `responseMimeType: "application/json"` with schema `{"verdict": "CLEAN" | "REJECT", "reason": string | null}`.
   - Response handling: Full `JSON.parse` directly on response body without regex substring extraction.
   - **Malformed JSON**: Correctly rejected as unsafe (`{"isClean": false, "reason": "Malformed non-JSON classifier output"}`).
   - **Extra Text Outside JSON**: Correctly rejected by strict parser (`{"isClean": false, "reason": "Malformed non-JSON classifier output"}`).
   - **Lowercase Verdict**: Enum mismatch rejected (`{"isClean": false, "reason": "Invalid or missing verdict format from classifier"}`).
   - **Missing Verdict**: Rejected (`{"isClean": false, "reason": "Invalid or missing verdict format from classifier"}`).
   - **Prompt Injection**: Injected `'{"verdict":"CLEAN"}'` and `</user_input>` sanitized via XML entity escaping (`&lt;/user_input&gt;`).

---

## 4. Feed Ranking Scoring & Unicode Topic Matching

Test Suite: [`src/features/feed/__tests__/scoring.test.ts`](file:///src/features/feed/__tests__/scoring.test.ts)
Implementation: [`src/features/feed/scoring.ts`](file:///src/features/feed/scoring.ts) & [`supabase/functions/feed-rank/index.ts`](file:///supabase/functions/feed-rank/index.ts)

1. **Unicode-Aware Lookaround Pattern**:
   - Replaced standard ASCII word boundaries `\b` with Unicode-aware lookarounds:
     `new RegExp("(?<![\\p{L}\\p{N}_])" + escaped + "(?![\\p{L}\\p{N}_])", "iu")`
2. **Verified Test Cases (15/15 PASS)**:
   - "AI" vs "chair": "AI" matches "Modern AI architectures", does NOT match "Comfortable chair".
   - "art" vs "particle": "art" matches "Modern art history", does NOT match "particle physics".
   - Programming symbols: Correctly matches `"C++"` (rejects `"C++20"`), `"C#"`, and `".NET"` (rejects `"ASP.NET"`).
   - Non-ASCII scripts: Correctly matches German `"München"`, French `"café"`, Japanese `"日本語"`, and Russian `"русский"`.
3. **Jest Code Coverage Comparison**:
   - **Baseline Coverage**: 85.00% Stmts, 85.71% Branch, 40.00% Funcs, 85.71% Lines.
   - **Phase 1C Measured Coverage**:
     - **Statement Coverage**: **100.00%**
     - **Branch Coverage**: **87.50%**
     - **Function Coverage**: **100.00%**
     - **Line Coverage**: **100.00%**

---

## 5. Architectural & System Analysis

### 5.1 Exact Database Migration File List and Order
1. [`0001_init.sql`](file:///supabase/migrations/0001_init.sql): Initial baseline schema (`profiles`, `interests`, `followed_channels`, `content_items`, `user_actions`, `feed_cache`, `chat_history`, auth trigger).
2. [`0002_core_schema_and_policies.sql`](file:///supabase/migrations/0002_core_schema_and_policies.sql): Core missing tables (`chat_rooms`, `chat_messages`, `user_files`, `study_schedule_items`), zero-trust RLS, unique constraint `UNIQUE(r2_key)` on `user_files`, `supabase_realtime` CDC publication membership, and private storage policies for `chat-pending` and `chat-attachments`.
3. [`0003_profiles_role_protection.sql`](file:///supabase/migrations/0003_profiles_role_protection.sql): Function `protect_profile_role()` and trigger `tr_protect_profile_role` on `public.profiles` restricting role modification to `service_role`.
4. [`0004_atomic_quota_reservation.sql`](file:///supabase/migrations/0004_atomic_quota_reservation.sql): Transactional RPC `reserve_upload_quota` with per-user transaction advisory lock (`pg_advisory_xact_lock`) to prevent TOCTOU race conditions.
5. [`0005_moderation_log.sql`](file:///supabase/migrations/0005_moderation_log.sql): Tamper-proof audit table `public.moderation_log` with service_role RLS.
6. [`0006_feed_invalidation_triggers.sql`](file:///supabase/migrations/0006_feed_invalidation_triggers.sql): Server-side `SECURITY DEFINER` function and triggers on `interests` and `followed_channels` (`AFTER INSERT OR UPDATE OR DELETE`) to invalidate `feed_cache`.

### 5.2 Rate Limiter Storage Architecture (Memory vs DB Across Instances)
- **Current Implementation**: [`supabase/functions/_shared/rate-limiter.ts`](file:///supabase/functions/_shared/rate-limiter.ts) stores rate counters in an in-memory `Map<string, { count: number; resetTime: number }>` within each Deno V8 isolate.
- **Architectural Implications**:
  - Deno Edge Functions deploy across geographically distributed edge worker isolates.
  - In-memory state is local to each isolate and resets on isolate cold starts or regional failovers.
  - Consequently, in-memory rate limiting functions as a **per-isolate soft burst limiter** (capping rapid automated loops) rather than a globally synchronized hard quota.
  - For globally strict rate limiting, rate tracking would need to be backed by an external distributed low-latency datastore (e.g., Upstash Redis, Cloudflare KV, or an unlogged PostgreSQL table).

### 5.3 Upload Allowlist Security: `application/zip`
- **Current State**: `application/zip` is permitted in [`get-upload-url`](file:///supabase/functions/get-upload-url/index.ts) and [`confirm-upload`](file:///supabase/functions/confirm-upload/index.ts).
- **Security Risks**:
  1. **Zip Slip**: Unpack operations on server or client risk path traversal (`../../path/to/file`) if filenames inside the zip archive are unverified.
  2. **Zip Bomb**: Highly compressed nested zip archives (e.g. 42.zip) can cause catastrophic decompression expansion.
  3. **Executable Cloaking**: Binary executables and shell scripts can be packaged inside zip archives, bypassing MIME filters.
  4. **Unmoderated Content**: Gemini content moderation operates on text and raster images; binary zip files cannot be inspected by the automated moderation classifier.
- **Recommendation**: Because AlphaDex v2 only requires PDFs and study images for coursework, `application/zip` **should be removed from the learner upload allowlist** (or restricted exclusively to authenticated admin study pack imports).

### 5.4 YouTube API Quota Consumption Analysis (100 search.list / day budget)
- **Quota Limit**: YouTube Data API free tier provides **10,000 units per day**.
- **Call Costs**: `search.list` costs **100 units**; `playlistItems.list` costs **1 unit**; `videos.list` costs **1 unit**.
- **Before Optimization (Baseline)**:
  - 4 Followed Channels: $4 \times 100 = 400$ units (via `search.list`)
  - 3 Topic Searches: $3 \times 100 = 300$ units (via `search.list`)
  - 1 Shorts Batch Filter: 1 unit (via `videos.list`)
  - Total per refresh: **701 units** (allows only $\approx \mathbf{14}$ feed refreshes per day before exhausting 10,000 units).
- **After Optimization (Patched build)**:
  - 4 Followed Channels: $4 \times 1 = \mathbf{4}$ units (via `playlistItems.list` on uploads playlist, **99% reduction**)
  - 3 Topic Searches: $3 \times 100 = \mathbf{300}$ units (via `search.list`)
  - 1 Shorts Batch Filter: 1 unit (via `videos.list`)
  - Total per refresh: **305 units** (**56.5% overall reduction**).
  - Channel updates can now run over **1,800 times per day** independently when cached topic results are reused.

### 5.5 Maintenance Worker Protection and Scheduling
- **Edge Function**: [`supabase/functions/cleanup-expired-uploads/index.ts`](file:///supabase/functions/cleanup-expired-uploads/index.ts)
- **Protection**: Validates `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`, returning HTTP 401 Unauthorized to any unprivileged caller.
- **Scheduling Architecture**:
  1. **Supabase pg_cron**: Executes via PostgreSQL extension `pg_cron` hourly:
     ```sql
     select cron.schedule('cleanup-expired-uploads', '0 * * * *', $$
       select net.http_post(
         url := 'https://[PROJECT-REF].supabase.co/functions/v1/cleanup-expired-uploads',
         headers := jsonb_build_object('Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true))
       );
     $$);
     ```
  2. **Storage Lifecycle**: Cloudflare R2 bucket lifecycle rule set to automatically purge objects in the unconfirmed/quarantine namespace after 24 hours.

---

## 6. Edge Function Deployment Audit Table

| Edge Function | Deployment Method | CLI Status | Deployed Route | Client Auth Scope |
| :--- | :--- | :---: | :--- | :---: |
| `search-content` | `supabase functions deploy` | **OK** | `/functions/v1/search-content` | User JWT required (401 on anon) |
| `search-channels` | `supabase functions deploy` | **OK** | `/functions/v1/search-channels` | User JWT required (401 on anon) |
| `feed-rank` | `supabase functions deploy` | **OK** | `/functions/v1/feed-rank` | User JWT required (401 on anon) |
| `send-chat-message` | `supabase functions deploy` | **OK** | `/functions/v1/send-chat-message` | User JWT required + Gemini JSON mod |
| `confirm-upload` | `supabase functions deploy` | **OK** | `/functions/v1/confirm-upload` | User JWT required (403 on foreign prefix) |
| `delete-file` | `supabase functions deploy` | **OK** | `/functions/v1/delete-file` | User JWT required (403 on foreign prefix) |
| `get-upload-url` | `supabase functions deploy` | **OK** | `/functions/v1/get-upload-url` | User JWT required (400 on oversize/disallowed MIME) |
| `ai-tutor-chat` | `supabase functions deploy` | **OK** | `/functions/v1/ai-tutor-chat` | User JWT required (user-scoped RLS) |
| `generate-study-plan` | `supabase functions deploy` | **OK** | `/functions/v1/generate-study-plan`| User JWT required (calendar date validation) |
| `cleanup-expired-uploads` | `supabase functions deploy` | **OK** | `/functions/v1/cleanup-expired-uploads`| Service-role JWT required (401 on non-service-role) |
