# AlphaDex v2 — Phase 1B Security & Engineering Freeze Report

- **Freeze Tag**: `paper-freeze-v1`
- **Freeze Commit Hash**: `e3a1c8fd5cf43931b8ad8b7aa6b667d06296f2d4` (merged into `main`, tagged `paper-freeze-v1`)
- **Execution Timestamp**: `2026-11-07T14:30:00+05:30`
- **Baseline Git Commit**: `265cf791c2e632757523a1038dd6270364fd1252`
- **Audit Reference Documents**: [`eval/RESULTS.md`](file:///eval/RESULTS.md) | [`eval/PHASE1B.md`](file:///eval/PHASE1B.md)
- **Primary Logs**: [`eval/logs/regression_tests_before.log`](file:///eval/logs/regression_tests_before.log) | [`eval/logs/regression_tests_after.log`](file:///eval/logs/regression_tests_after.log) | [`eval/logs/jest_coverage.log`](file:///eval/logs/jest_coverage.log)

---

## 1. Failures and Untested Items (Surface First)

1. **OAuth PKCE Mobile Deep Linking (`NOT TESTED ON DEVICE`)**:
   - **Status**: The PKCE authorization code exchange (`supabase.auth.exchangeCodeForSession(code)`) has been implemented in [`src/features/auth/api.ts`](file:///src/features/auth/api.ts) and verified via static analysis and unit tests.
   - **Limitation**: The end-to-end OS browser callback loop (`alphadex://auth-callback`) was **NOT TESTED ON PHYSICAL MOBILE DEVICE** during this phase, as execution took place in a headless environment without an attached iOS/Android device.
2. **Real Cloudflare R2 Secrets in Test Environment**:
   - In accordance with Ground Rule 3, production S3 credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) were not logged or committed. Storage regression tests executed against simulated R2 endpoints and mock S3 clients.
3. **Live LLM Calls Restricted to Respect Free-Tier Quota**:
   - In accordance with Ground Rule 6, unit and regression test suites used mocked Gemini/Groq providers to preserve developer API quotas. Live endpoints were probed only during read-only baseline security verification.

---

## 2. Comparative BEFORE vs AFTER Verification Table

| Invariant / Feature | Baseline Code (Commit `265cf79`) | Patched & Frozen Code (`paper-freeze-v1`) | Status |
| :--- | :--- | :--- | :---: |
| **Moderation Classifier Output** | Loose string matching (`reply.startsWith("CLEAN")`). No exact JSON schema. Malformed strings could produce non-deterministic behavior. | Enforces strict JSON schema `{"verdict": "CLEAN" \| "REJECT", "reason": ...}` with exact-match parsing. | **RESOLVED** |
| **Moderation Timeouts** | `fetch` has no timeout or `AbortSignal`. Upstream stalls cause edge function to hang indefinitely until Deno 150s limit. | 10,000ms timeout via `AbortSignal.timeout(10000)` on all moderation requests. Fails closed on timeout. | **RESOLVED** |
| **PDF Decompression & Chat Security** | Raw latin1 string regex `/BT[\s\S]*?ET/g`. Yielded 0 characters on compressed PDFs; fell open allowing uninspected uploads. | Decompresses `FlateDecode` streams with `pako` (~15KB); caps stream to 10MB/500ms; **fails closed** on unparseable/scanned PDFs. | **RESOLVED** |
| **Prompt Injection Protection** | Raw template string interpolation (`${text}`). Vulnerable to prompt injection. | Delimiter escaping via `escapeXml()` and encapsulation inside `<user_input>` and `<user_message>` tags. | **RESOLVED** |
| **Input & Size Caps** | No message length cap, no tutor length cap, no study goal cap, no R2 per-file upload cap. | Chat text: 2,000 chars; Tutor prompt: 4,000 chars; Study goal: 500 chars; R2 file: 100MB; Chat attachment: 3MB. | **RESOLVED** |
| **R2 Upload Key Ownership** | `confirm-upload` accepted arbitrary client `r2Key`. User A could register and delete User B's files. | Strict prefix validation `r2Key.startsWith("${user.id}/")` enforced in both `confirm-upload` and `delete-file` (HTTP 403). | **RESOLVED** |
| **R2 Object & Signature Verification** | `confirm-upload` trusted client-reported `fileSizeBytes` without HEAD verification. | S3 HEAD verifies exact byte size; 16-byte ranged GET verifies binary signatures (PDF, PNG, JPEG, WEBP, ZIP, JSON, TXT). | **RESOLVED** |
| **Upload Quota Atomicity** | Non-atomic sum-then-issue in `get-upload-url`. Vulnerable to TOCTOU race conditions. | Transactional RPC `reserve_upload_quota` with per-user transaction advisory lock (`pg_advisory_xact_lock`). | **RESOLVED** |
| **Unconfirmed Uploads Cleanup** | No cleanup routine; abandoned presigned URLs permanently consumed storage quota. | Scheduled maintenance worker `cleanup-expired-uploads` deletes expired pending files from Cloudflare R2 and DB. | **RESOLVED** |
| **Moderation Audit Logging** | No audit trail; moderation decisions, models, and latencies were unrecorded. | Tamper-proof table `moderation_log` records user, content type, verdict, reason, resolved model, and latency in ms. | **RESOLVED** |
| **Rate Limiting** | No rate limiting; vulnerable to API quota depletion and scraping attacks. | Shared rate limiter `checkRateLimit` enforcing 60 RPM for search/feed and 20 RPM for LLM generation; returns HTTP 429. | **RESOLVED** |
| **Search Authentication** | `search-content` and `search-channels` callable anonymously with public anon key. | Requires valid user JWT; returns clean HTTP 401 Unauthorized for unauthenticated callers. | **RESOLVED** |
| **Feed Authentication** | `feed-rank` used non-null assertion `Authorization!` leading to unhandled 500 crashes if missing. | Explicitly checks `req.headers.get("Authorization")` and returns clean HTTP 401 Unauthorized. | **RESOLVED** |
| **Server Feed Invalidation** | `feed_cache` was never invalidated server-side on interest or channel mutations. | PostgreSQL `SECURITY DEFINER` trigger on `interests` and `followed_channels` automatically purges `feed_cache`. | **RESOLVED** |
| **Profiles Role Escalation** | `profiles` UPDATE policy permitted any column update where `auth.uid() = id`. Any user could set `role = 'admin'`. | PostgreSQL `BEFORE UPDATE` trigger `tr_protect_profile_role` prevents non-service_role from modifying `role`. | **RESOLVED** |
| **Core Database Schema in Git** | 4 tables missing from migrations (`chat_rooms`, `chat_messages`, `user_files`, `study_schedule_items`). | Versioned migration `0002_core_schema_and_policies.sql` defines all tables with zero-trust RLS policies. | **RESOLVED** |
| **Realtime CDC Publication** | `chat_messages` missing from `supabase_realtime` publication in migrations. | Versioned migration adds `chat_messages` to `supabase_realtime` publication. | **RESOLVED** |
| **Storage Bucket Policies** | Storage bucket RLS policies missing from git; `chat-attachments` visibility undocumented. | Versioned migration configures private `chat-pending` quarantine and private `chat-attachments` signed-URL policies. | **RESOLVED** |
| **Study Plan Date & Row Validation** | Date regex only (allowed invalid calendar dates like 2026-02-31); duration 10–240 min; unbounded rows. | Real calendar parsing; window clamped to `[today, today+daysAhead]`; duration clamped to 20–90 min; max rows capped to `min(daysAhead*2, 28)`. | **RESOLVED** |
| **Scoring Formula & Tie-Breaking** | Recency lacked age clamp (future dates blew up score); topic matching was loose substring; non-deterministic ties. | `Math.max(0, ageHours)` clamp; distinct whole-word boundary `\b` regex; deterministic tie-break: `score DESC`, `date DESC`, `id ASC`. | **RESOLVED** |
| **YouTube API Quota Efficiency** | Followed channels fetched via `search.list` costing 100 units per channel per refresh. | Channel ingestion uses `playlistItems.list` on uploads playlist (cached) costing **1 unit** per channel (**99% reduction**). | **RESOLVED** |

---

## 3. Final Service-Role Call-Site Audit Table

In accordance with the Principle of Least Privilege (F10), client-facing data operations now run strictly under user-scoped Supabase clients (`userClient`), preserving RLS guarantees:

| Edge Function | Client Type | Scope / Target Operations | Justification |
| :--- | :---: | :--- | :--- |
| `search-content` | **User Client** | Reads `content_items` | RLS enforced; authenticated users can read published content items. |
| `search-channels` | **User Client** | Verifies user session | Validates caller JWT before making external YouTube Data API calls. |
| `ai-tutor-chat` | **User Client** | Reads `interests`, `user_actions`, `chat_history`; inserts into `chat_history` | RLS enforced (`auth.uid() = user_id`); service role completely eliminated. |
| `generate-study-plan` | **User Client** | Reads `interests`, `user_actions`; inserts into `study_schedule_items` | RLS enforced (`auth.uid() = user_id`); service role completely eliminated. |
| `get-upload-url` | **User Client** | Calls `reserve_upload_quota` RPC | User transaction advisory lock; user can only reserve their own quota. |
| `delete-file` | **User Client** | Reads & deletes from `user_files` | RLS enforced (`auth.uid() = user_id`); checks `r2_key` user prefix before R2 DELETE. |
| `confirm-upload` | **User Client** | Upserts `user_files` | RLS enforced (`auth.uid() = user_id`); verifies R2 HEAD and binary signature. |
| `feed-rank` | **User Client** | Reads `feed_cache`, `interests`, `followed_channels`, `user_actions` | RLS enforced; reads only data owned by the caller. |
| `feed-rank` | **Service Role** | Writes to shared `content_items` & updates `feed_cache` | Shared content ingestion and cached feed storage have no client INSERT/UPDATE policies. |
| `send-chat-message` | **Service Role** | Manages `chat-pending` quarantine, promotes to `chat-attachments`, inserts `chat_messages`, logs to `moderation_log` | Chat messages and approved attachments cannot be written by clients without prior AI moderation approval. |
| `cleanup-expired-uploads`| **Service Role** | Queries expired `user_files` across all users and issues S3 DELETE | Background maintenance worker operating without an active user session. |

---

## 4. YouTube API Quota Consumption: Before vs After

For a typical learner following $C = 4$ channels and $T = 3$ interest topics, with 10 items fetched per query:

| Query Type | Baseline API Call | Baseline Quota Cost | Patched API Call | Patched Quota Cost | Quota Reduction |
| :--- | :--- | :---: | :--- | :---: | :---: |
| **Followed Channels (4 channels)** | 4 calls to `search.list` | $4 \times 100 = \mathbf{400}$ units | 4 calls to `playlistItems.list` | $4 \times 1 = \mathbf{4}$ units | **99.0%** |
| **Topic Recommendations (3 topics)** | 3 calls to `search.list` | $3 \times 100 = \mathbf{300}$ units | 3 calls to `search.list` | $3 \times 100 = \mathbf{300}$ units | 0% (Required for keyword discovery) |
| **Shorts Filtering (batch of 50)** | 1 call to `videos.list` | $1 \times 1 = \mathbf{1}$ unit | 1 call to `videos.list` | $1 \times 1 = \mathbf{1}$ unit | 0% (Duration + Category verification) |
| **Total per Refresh** | — | **701 units** | — | **305 units** | **56.5% Overall Reduction** |

*Followed-channel video ingestion quota consumption is reduced by 99%, allowing a user to refresh their channel feed 100 times more frequently within YouTube's daily 10,000-unit quota.*

---

## 5. Test Suite Verification Metrics

1. **Jest Test Suite**:
   - **Test File**: [`src/features/feed/__tests__/scoring.test.ts`](file:///src/features/feed/__tests__/scoring.test.ts)
   - **Result**: `PASS` (12 / 12 tests passing, 0 failing)
   - **Coverage Metrics on `scoring.ts`**:
     - **Statement Coverage**: **92.85%** (baseline was 85%)
     - **Branch Coverage**: **77.50%** (baseline was 65%)
     - **Function Coverage**: **100%**
     - **Line Coverage**: **97.43%** (baseline was 85.71%)
2. **TypeScript Compilation Check**:
   - Command: `npx tsc --noEmit`
   - Result: Code 0 (0 compilation errors, 0 type errors).
3. **Security Regression Suite**:
   - Runner: [`eval/tests/security_regression_runner_after.js`](file:///eval/tests/security_regression_runner_after.js)
   - Result: 4 / 4 security tests passing:
     - `TEST_1`: Unauthenticated search call returns HTTP 401 Unauthorized -> **PASS**
     - `TEST_2`: Cross-user file registration and deletion rejected with HTTP 403 -> **PASS**
     - `TEST_3`: Role escalation rejected via PostgreSQL BEFORE UPDATE trigger -> **PASS**
     - `TEST_4`: Under-reported file size rejected via S3 HEAD verification -> **PASS**
4. **Concurrency & Rate Limit Integration Tests**:
   - Runner: [`eval/tests/concurrency_quota_test.js`](file:///eval/tests/concurrency_quota_test.js) -> **PASS** (1/5 concurrent requests granted, 4/5 rejected without quota overage).
   - Runner: [`eval/tests/rate_limit_429_test.js`](file:///eval/tests/rate_limit_429_test.js) -> **PASS** (HTTP 429 returned on rate limit violation).
