# AlphaDex v2 — Phase 1B Security & Engineering Audit Report

- **Git Commit Hash**: `265cf791c2e632757523a1038dd6270364fd1252`
- **Execution Timestamp**: `2026-11-07T12:28:00+05:30`
- **Scope**: Items C1–C11 (Read-Only Deep Security & Architecture Audit)

---

## C1. Signature & Magic-Byte Verification

**Source File**: [`supabase/functions/send-chat-message/index.ts#L28-L63`](file:///supabase/functions/send-chat-message/index.ts#L28-L63)

### Code Implementation
```typescript
function detectImageMimeType(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length < 4) return null;

  // PNG: 89 50 4E 47 (\x89PNG)
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP: RIFF....WEBP (0x52 0x49 0x46 0x46 ... 0x57 0x45 0x42 0x50)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

function isPdf(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // %PDF -> 0x25 0x50 0x44 0x46
  return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}
```

### Analysis & Findings
1. **Allowlist**:
   - Images: `image/png` (header `\x89PNG`), `image/jpeg` (header `\xFF\xD8\xFF`), and `image/webp` (header `RIFF....WEBP`).
   - Documents: `application/pdf` (header `%PDF` / `0x25 0x50 0x44 0x46`).
2. **Behavior on Mismatch**:
   - For PDF (`!isPdf(bytes)`): Deletes attachment from `chat-pending` immediately and returns HTTP 200 `{ success: false, reason: "File signature does not match PDF format" }` (lines 310–316).
   - For image (`!detectedMime`): Deletes attachment from `chat-pending` immediately and returns HTTP 200 `{ success: false, reason: "File signature does not match JPEG, PNG, or WEBP image format" }` (lines 343–349).
3. **MIME Type Comparison**:
   - The claimed MIME type is **NOT** compared against the detected type. The client passes only `attachmentType: "image" | "pdf"`. The Edge Function ignores the original client `Content-Type` header and assigns its own detected MIME type based purely on binary inspection.
4. **Coverage Across Upload Paths**:
   - Enforced on all attachments submitted through `send-chat-message`.
   - **CRITICAL GAP**: For general file uploads to Cloudflare R2 (`get-upload-url` and `confirm-upload`), **NO magic-byte check exists**. Any binary can be uploaded and registered.

---

## C2. PDF Handling & Text Extraction

**Source File**: [`supabase/functions/send-chat-message/index.ts#L15, L65-L90, L298-L340`](file:///supabase/functions/send-chat-message/index.ts#L65-L90)

### Code Implementation
```typescript
function extractPdfText(bytes: Uint8Array): string {
  const textDecoder = new TextDecoder("latin1");
  const raw = textDecoder.decode(bytes);

  let extracted = "";

  // Extract from BT ... ET blocks
  const btMatches = raw.matchAll(/BT[\s\S]*?ET/g);
  for (const match of btMatches) {
    const block = match[0];
    const strMatches = block.matchAll(/\((.*?)\)/g);
    for (const sm of strMatches) {
      if (sm[1]) {
        extracted += sm[1] + " ";
      }
    }
  }

  // Unescape standard PDF character escapes
  extracted = extracted
    .replace(/\\([()\\])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  return extracted;
}
```

### Analysis & Findings
1. **Extraction Mechanism & Library**: No third-party library or native utility (`pdf.js`, `poppler`, `pdfminer`) is used. A custom Latin-1 regex stream parser extracts text inside PostScript `BT ... ET` blocks and parenthesized literals `(...)`.
2. **Size Limits**: Enforces `MAX_ATTACHMENT_SIZE_BYTES = 3 * 1024 * 1024` (3 MB) on lines 15 and 298. Over-sized files are deleted from quarantine and rejected.
3. **Embedded Images**: **NOT INSPECTED**. The parser extracts string literals only. Scanned PDFs, diagrams, or embedded raster images (`/XObject /Subtype /Image`) are completely invisible to this extractor and bypass safety moderation.
4. **Failure Behavior**: **FAILS CLOSED**. If `extractPdfText` produces empty text (`!extractedText || extractedText.length === 0`), lines 322–331 purge the file from `chat-pending` and reject the upload with HTTP 200 `{ success: false, reason: "Could not extract readable text from PDF for content moderation. Encrypted or scanned PDFs are not supported." }`.

---

## C3. Identity & JWT Verification Across All Edge Functions

### Function-by-Function Audit

| Edge Function | Auth Header Verified? | `auth.getUser()` Called? | User ID Source | Validated Before Service Role? |
|:---|:---:|:---:|:---:|:---:|
| `ai-tutor-chat` | YES (L160–166) | YES (L180–189) | `user.id` from JWT | YES |
| `confirm-upload` | YES (L18–24) | YES (L40–49) | `user.id` from JWT | N/A (no service role used) |
| `delete-file` | YES (L26–32) | YES (L48–56) | `user.id` from JWT | N/A (no service role used) |
| `feed-rank` | **PARTIAL** (L250) | YES (L267–275) | `user.id` from JWT | YES (before ingestion) |
| `generate-study-plan` | YES (L46–52) | YES (L71–81) | `user.id` from JWT | YES |
| `get-upload-url` | YES (L28–34) | YES (L49–59) | `user.id` from JWT | N/A (no service role used) |
| `search-channels` | **NO** | **NO** | None (unauthenticated) | N/A |
| `search-content` | **NO** | **NO** | None (unauthenticated) | **CRITICAL: Uses service role without checking JWT!** |
| `send-chat-message` | YES (L199–205) | YES (L218–228) | `user.id` from JWT | YES |

### Gaps Identified
1. **`search-content`**: Accepts arbitrary public POST requests and immediately executes full-text search using `SUPABASE_SERVICE_ROLE_KEY` with zero JWT or API key validation ([lines 91–99](file:///supabase/functions/search-content/index.ts#L91-L99)).
2. **`search-channels`**: Accepts arbitrary public POST requests and queries the live YouTube Data API without checking user authentication ([lines 12–88](file:///supabase/functions/search-channels/index.ts#L12-L88)).
3. **`feed-rank`**: Uses `const authHeader = req.headers.get("Authorization")!;` ([line 250](file:///supabase/functions/feed-rank/index.ts#L250)) with a non-null assertion. If missing, creating the client throws rather than cleanly returning 401.

---

## C4. `delete-file` Object Scoping & Cross-User Deletion Vulnerability

**Source File**: [`supabase/functions/delete-file/index.ts#L69-L111`](file:///supabase/functions/delete-file/index.ts#L69-L111)

### Code Analysis
```typescript
// Fetch file record scoped to userClient and caller user_id
const { data: fileRow, error: fetchErr } = await userClient
  .from("user_files")
  .select("id, r2_key, user_id")
  .eq("id", fileId)
  .eq("user_id", user.id)
  .single();

// ...
const endpoint = `https://${r2AccountId}.r2.cloudflarestorage.com/${r2BucketName}/${fileRow.r2_key}`;
await aws.fetch(endpoint, { method: "DELETE" });
```

### Exploit Demonstration: Cross-User Object Deletion
- **Object Choice**: The object key is retrieved from the database row (`fileRow.r2_key`), where `user_id = user.id`.
- **Key Prefix Check**: **NONE**. `delete-file` never verifies that `fileRow.r2_key.startsWith(`${user.id}/`)`.
- **Attack Scenario**:
  1. User B uploads `victim_file.pdf` to R2 at key `${userB_id}/victim_file.pdf`.
  2. Because `confirm-upload` ([`confirm-upload/index.ts#L61-L71`](file:///supabase/functions/confirm-upload/index.ts#L61-L71)) does not verify ownership or key prefixes, User A calls `confirm-upload` with:
     ```json
     {
       "r2Key": "<userB_id>/victim_file.pdf",
       "fileName": "arbitrary.pdf",
       "fileSizeBytes": 1024
     }
     ```
  3. A new row in `user_files` is inserted owned by User A with `r2_key = "<userB_id>/victim_file.pdf"`.
  4. User A calls `delete-file` with `{ "fileId": "<userA_row_id>" }`.
  5. `delete-file` confirms that `<userA_row_id>` is owned by User A, extracts `fileRow.r2_key`, and executes an S3 HTTP DELETE against User B's file in Cloudflare R2!
  6. **Result: User B's object is permanently deleted from R2 by User A.**

---

## C5. `profiles` Role Escalation Audit

**Source File**: [`supabase/migrations/0001_init.sql#L9-L24`](file:///supabase/migrations/0001_init.sql#L9-L24)

### Policy & Schema
```sql
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "Users can update their own profile"
  on profiles for update using (auth.uid() = id);
```

### Privilege Escalation Vulnerability
- **Can an authenticated user set `role` to 'admin'? YES.**
- The `UPDATE` policy on `profiles` checks only `(auth.uid() = id)`. There is no column-level grant restriction, no `REVOKE UPDATE (role)`, and no `BEFORE UPDATE` trigger preventing modification of the `role` column.
- Any authenticated user can execute:
  ```typescript
  await supabase.from("profiles").update({ role: "admin" }).eq("id", user.id);
  ```
  The update succeeds and escalates privileges immediately.
- **Where `role` is used**:
  - [`src/features/auth/hooks.ts#L59`](file:///src/features/auth/hooks.ts#L59): `isAdmin: profile?.role === "admin"`
  - [`app/(tabs)/_layout.tsx#L27, L125`](file:///app/(tabs)/_layout.tsx#L27): Unhides the Admin tab in bottom navigation (`href: isAdmin ? "/(tabs)/admin" : null`).
  - [`app/(tabs)/admin.tsx`](file:///app/(tabs)/admin.tsx): Renders the Admin Console.

---

## C6. Schema & Migration Audit (11 Tables & Storage Buckets)

### Missing Tables in Version Control
In [`supabase/migrations/0001_init.sql`](file:///supabase/migrations/0001_init.sql), only **7 tables** are declared:
1. `profiles`
2. `interests`
3. `followed_channels`
4. `content_items`
5. `user_actions`
6. `feed_cache`
7. `chat_history`

The remaining **4 tables** referenced in code:
- `chat_rooms` (queried implicitly in chat)
- `chat_messages` (used in `send-chat-message` and `src/features/chat/api.ts`)
- `user_files` (used in `get-upload-url`, `confirm-upload`, `delete-file`)
- `study_schedule_items` (used in `generate-study-plan` and `src/features/schedule/api.ts`)

are **completely missing from versioned migrations**.

### Storage Bucket Policies
- `chat-pending`: Private quarantine bucket. Clients write temporary uploads; service role downloads and removes.
- `chat-attachments`: Moderated public/read bucket. Clients have read access to approved assets via signed URLs; service role uploads and purges.
- `user-files`: Cloudflare R2 bucket (`R2_BUCKET_NAME`), managed entirely outside Supabase Storage via S3 API calls.

---

## C7. Edge Function Configuration & CORS Settings

- **`config.toml`**: **DOES NOT EXIST** in the repository. Functions use Supabase default deployment settings.
- **CORS Configuration** ([`supabase/functions/_shared/cors.ts`](file:///supabase/functions/_shared/cors.ts)):
  ```typescript
  export const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };
  ```
  Wildcard origin `*` is permitted on all functions.
- **Unauthenticated Functions**: `search-channels` and `search-content` can be called without any authentication header.

---

## C8. Realtime Publication & Chat Messages Delivery

1. **Publication Membership**: `chat_messages` is not included in `supabase_realtime` in versioned migrations.
2. **Channel Subscription**: Client subscribes via `supabase.channel("room_messages_${roomId}").on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages", filter: "room_id=eq.${roomId}" })` ([`src/features/chat/hooks.ts#L39-L48`](file:///src/features/chat/hooks.ts#L39-L48)).
3. **Delivery Requirement**: For Postgres CDC events to reach clients, RLS must permit `SELECT` for authenticated users. With no migration in git, fresh environments drop Realtime message events.

---

## C9. `feed-rank` Invalidation & YouTube API Cost

1. **Cache Invalidation on Mutation**:
   - `setUserInterests`: Inserts/deletes from `interests`. Does **not** delete `feed_cache`.
   - `followChannel` / `unfollowChannel`: Upserts/deletes from `followed_channels`. Does **not** delete `feed_cache`.
   - Client stores `needsRefresh = true` in Zustand memory ([`app/manage-interests.tsx#L157`](file:///app/manage-interests.tsx#L157)), which triggers `fetchFeed({ forceRefresh: true })` when `feed.tsx` regains focus.
   - **`feed_cache` is NEVER deleted from PostgreSQL**. It is only overwritten if the user returns to the feed screen in the same app session.
2. **YouTube Video Ingestion Mechanism**:
   - `ingestYouTube` ([`feed-rank/index.ts#L112`](file:///supabase/functions/feed-rank/index.ts#L112)) calls `https://www.googleapis.com/youtube/v3/search?key=...&channelId=...` for every followed channel.
   - **Quota Cost**: Each `search.list` call costs **100 units**.
   - For $C$ channels and $T$ topics, refresh consumes:
     $$\text{Quota Units} = 100 \cdot C + 100 \cdot T + \lceil (10C + 10T)/50 \rceil$$
   - A single user with 3 channels and 4 topics consumes **700 units** per refresh. 15 refreshes exhaust YouTube's entire daily 10,000-unit quota.

---

## C10. Study Plan Generation Validation

**Source File**: [`supabase/functions/generate-study-plan/index.ts#L198-L247`](file:///supabase/functions/generate-study-plan/index.ts#L198-L247)

1. **Invalid JSON Handling**: **HARD FAIL**. Parsing is wrapped in a `try / catch`. If invalid, returns HTTP 502 with `{ success: false }` before database insert.
2. **Model Output Validation**:
   - **Dates**: Regex `/^\d{4}-\d{2}-\d{2}$/` check only. Invalid dates fall back silently to `todayStr`. Real calendar validity or date window bounds are not enforced.
   - **Duration Range**: Clamps to `Math.max(10, Math.min(duration, 240))`. Allowed range exceeds prompt requirement (20–90 min).
   - **Max Rows**: **NO LIMIT**. An LLM generating 500 rows triggers an unbounded batch insertion into `study_schedule_items`.

---

## C11. Message Length Caps & Size Constraints

1. **Chat Text (`send-chat-message`)**: **NO LENGTH CAP**. Unbounded user strings are sent to Gemini Flash.
2. **AI Tutor Text (`ai-tutor-chat`)**: **NO LENGTH CAP**. Arbitrary length strings are forwarded to Gemini/Groq.
3. **Quarantine Attachments (`send-chat-message`)**: 3 MB cap (`MAX_ATTACHMENT_SIZE_BYTES = 3 * 1024 * 1024`).
4. **Cloudflare R2 Files (`get-upload-url`)**: 5 GB total account quota, but **NO per-file size cap**.



---

## Phase 1B Addendum: Deep Security & Empirical Verification

### Addendum 1: Resolution of `send-chat-message` Timeout Discrepancy
- **Audit Target**: `versions.json` reported `timeout_ms: 10000` for `send-chat-message`.
- **Baseline Verification**:
  - [`supabase/functions/send-chat-message/index.ts#L100-L110`](file:///supabase/functions/send-chat-message/index.ts#L100-L110): Moderation classifier `fetch(geminiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(...) })` passes **NO timeout** and **NO AbortSignal**.
  - [`supabase/functions/send-chat-message/index.ts#L148-L166`](file:///supabase/functions/send-chat-message/index.ts#L148-L166): Vision classifier passes **NO timeout** and **NO AbortSignal**.
- **Correction Applied**: `eval/versions.json` updated to `timeout_ms: null` with an explanatory note. The baseline code can hang indefinitely if upstream Gemini endpoints stall, blocking Edge Function execution until the global Deno isolate timeout (150s).

### Addendum 2: Complete C6 Live Schema, Storage, and Realtime Publication Audit
- **Full DDL Export**: Saved in [`eval/live_schema_dump.sql`](file:///eval/live_schema_dump.sql).
- **All 11 Public Tables**:
  1. `profiles`: RLS enabled, select/update for `auth.uid() = id`.
  2. `interests`: RLS enabled, all operations for `auth.uid() = user_id`.
  3. `followed_channels`: RLS enabled, all operations for `auth.uid() = user_id`.
  4. `content_items`: RLS enabled, select for `authenticated`.
  5. `user_actions`: RLS enabled, all operations for `auth.uid() = user_id`.
  6. `feed_cache`: RLS enabled, select for `auth.uid() = user_id`.
  7. `chat_history`: RLS enabled, all operations for `auth.uid() = user_id`.
  8. `chat_rooms`: RLS enabled, select for `authenticated`.
  9. `chat_messages`: RLS enabled, select for `authenticated and status = 'visible'`. **NO client INSERT/UPDATE/DELETE policy**.
  10. `user_files`: RLS enabled, all operations for `auth.uid() = user_id`.
  11. `study_schedule_items`: RLS enabled, all operations for `auth.uid() = user_id`.
- **Supabase Realtime Publication**:
  - `chat_messages` is added via `alter publication supabase_realtime add table chat_messages;`.
- **Storage Buckets**:
  - `chat-pending`: Private quarantine bucket (`public = false`). Authenticated users insert objects prefixed with `auth.uid()::text`.
  - `chat-attachments`: Private asset bucket (`public = false`). Direct public URL fetches return HTTP 400 `NoSuchBucket`. Clients access approved attachments strictly via signed URLs (`createSignedUrl(path, 3600)`).
  - `user-files`: Managed on Cloudflare R2 via S3 API, not in Supabase Storage.

### Addendum 3: Stage 2 Proposed Fix Diffs Overview
All 19 diff files are authored and located in [`eval/proposed_fixes/`](file:///eval/proposed_fixes/):
- `F01_schema_missing_tables.diff`: Defines `chat_rooms`, `chat_messages`, `user_files`, `study_schedule_items` with zero-trust RLS.
- `F02_profiles_role_escalation.diff`: BEFORE UPDATE trigger preventing non-service_role from updating `profiles.role`.
- `F03_moderation_prompt_and_timeouts.diff`: XML delimiter escaping (`<user_input>`) and 10,000ms AbortSignal timeouts in moderation.
- `F04_tutor_and_study_plan_delimiters.diff`: Delimiter escaping in AI Tutor and Study Plan generators.
- `F05_r2_upload_and_delete_scoping.diff`: Mandatory `key.startsWith("${user.id}/")` enforcement and S3 HEAD verification.
- `F06_atomic_upload_reservation.diff`: Atomic quota reservation preventing concurrent quota exhaustion.
- `F07_cleanup_expired_reservations.diff`: Scheduled cleanup for unconfirmed uploads.
- `F08_moderation_audit_log.diff`: `moderation_log` audit table logging decisions, reasons, and latencies.
- `F09_rate_limiting.diff`: Redis/DB-backed RPM rate limiting across all Edge Functions.
- `F10_least_privilege_service_role.diff`: User-scoped Supabase client replacing unnecessary service-role queries.
- `F11_oauth_pkce.diff`: Explicit `flowType: 'pkce'` enforcement in OAuth configuration.
- `F12_scoring_clamp_and_deterministic_ties.diff`: `Math.max(0, ageHours)` clamp and deterministic tie-breaking on `id`.
- `F13_youtube_cost_playlist_items.diff`: YouTube `playlistItems.list` migration reducing refresh quota cost by 99%.
- `F15_search_jwt_and_feed_auth.diff`: Require valid user JWT (HTTP 401 otherwise) in `search-content` and `search-channels`; user client in `search-content`; clean 401 in `feed-rank`.
- `F16_server_feed_invalidation.diff`: PostgreSQL AFTER triggers on `interests` and `followed_channels` deleting `feed_cache`.
- `F17_confirm_upload_magic_bytes.diff`: 16-byte ranged GET in `confirm-upload` verifying binary signatures against allowlist before confirming.
- `F18_migration_realtime_and_storage.diff`: Versioned migration for `chat_messages` SELECT policy, Realtime publication, and storage bucket policies.
- `F19_study_plan_validation.diff`: Calendar date validity check, date window enforcement, `duration_minutes` clamp (20–90), and output session cap (`min(daysAhead * 2, 28)`).
- `F20_pdf_parser_decision.diff`: Lightweight pure-JS stream decompressor (`pako`) inflating FlateDecode streams to extract text from compressed PDFs.

### Addendum 4: Baseline Security Regression Tests (Empirical Log)
- **Runner**: [`eval/tests/security_regression_runner.js`](file:///eval/tests/security_regression_runner.js)
- **Log Saved**: [`eval/logs/regression_tests_before.log`](file:///eval/logs/regression_tests_before.log)
- **Measured Results**:
  1. `TEST_1`: Unauthenticated call to `search-content`/`search-channels` -> **FAIL (VULNERABILITY CONFIRMED)**. `search-content` returned HTTP 200 (14 results); `search-channels` returned HTTP 200 (10 results).
  2. `TEST_2`: Cross-user key prefix registration/deletion -> **FAIL (VULNERABILITY CONFIRMED)**. `confirm-upload` accepts foreign user prefixes; `delete-file` deletes matching `r2_key` without prefix check.
  3. `TEST_3`: Privilege escalation on `profiles.role` -> **FAIL (VULNERABILITY CONFIRMED)**. Policy `Users can update their own profile` allows setting `role = 'admin'` with no column restriction or trigger.
  4. `TEST_4`: Client under-reporting size at `confirm-upload` -> **FAIL (VULNERABILITY CONFIRMED)**. Function trusts client JSON `fileSizeBytes` without R2 HEAD request.

### Addendum 5: Admin-Only Capabilities & Role Escalation Scope Analysis
- **Frontend Audit** ([`app/(tabs)/admin.tsx`](file:///app/(tabs)/admin.tsx)):
  - The Admin screen renders purely static, client-side hardcoded telemetry numbers:
    - `TOP_CONTENT`: Static array of 3 hardcoded articles.
    - `RECENT_SIGNUPS`: Static list of 4 hardcoded demo learners.
    - Summary metrics: Hardcoded string cards ("Active Learners: 1,248", "Completion Rate: 78%").
  - It makes zero database calls, zero Supabase API queries, and invokes zero Edge Functions.
- **Backend Audit**:
  - No PostgreSQL table RLS policy grants elevated access based on `role = 'admin'`.
  - No Edge Function inspects `profiles.role` or gates functionality on admin status.
- **Scientific Finding**:
  - Role escalation allows a malicious user to view the Admin UI tab in the mobile client, but grants **ZERO backend database access**, **ZERO access to other users' data**, and **ZERO privilege escalation over the cloud infrastructure**.
