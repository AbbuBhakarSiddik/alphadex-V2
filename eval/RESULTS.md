# AlphaDex v2 — Code Audit & Measured Baseline Results

- **Git Commit Hash**: `265cf791c2e632757523a1038dd6270364fd1252`
- **Execution Timestamp**: `2026-11-07T12:13:00+05:30`
- **Phase**: Phase 1 — Code Audit (Read-Only)

---

## A1. `send-chat-message` Moderation Failure Modes & Insertion Flow

**Source File**: [`supabase/functions/send-chat-message/index.ts`](file:///supabase/functions/send-chat-message/index.ts)

### Error Handling Behavior

1. **Provider Non-2xx (e.g. 4xx, 5xx)**:
   - Handled at lines 112–118 (text) and lines 168–174 (image):
     ```typescript
     if (!res.ok) {
       const errText = await res.text();
       return {
         isClean: false,
         reason: `Moderation service error (${res.status}): ${errText.slice(0, 100)}`,
       };
     }
     ```
   - Returns `{ isClean: false, reason: ... }`. The function deletes the pending file in `chat-pending` (if present) and immediately responds to the client with HTTP 200 `{ success: false, reason: ... }` (lines 258–266, 334–340, 354–360).

2. **Timeout**:
   - `fetch` is invoked without an `AbortSignal` or timeout configuration (lines 100–110, 148–166). If a platform or network timeout occurs, it throws an exception caught in `catch (err)`:
     ```typescript
     } catch (err) {
       return {
         isClean: false,
         reason: err instanceof Error ? err.message : "Moderation check failed",
       };
     }
     ```
     (Lines 129–134 for text, lines 185–190 for image).
   - Because `isClean: false`, execution branches into rejection: any attachment in `chat-pending` is deleted, and the client receives `{ success: false, reason: ... }`. **It fails closed.**

3. **Rate Limit (HTTP 429)**:
   - Provider HTTP 429 triggers `!res.ok` (lines 112, 168), returning `{ isClean: false, reason: "Moderation service error (429): ..." }`.
   - The file is deleted from `chat-pending`, and the request returns `{ success: false }`. No record is inserted into `chat_messages`.

4. **Malformed / Non-JSON Classifier Output**:
   - If `res.json()` fails to parse, it throws into `catch (err)` and returns `{ isClean: false, reason: err.message }`.
   - If JSON parses but lacks candidate text, `reply` defaults to `""` (lines 121, 177).
   - In both cases, `reply.toUpperCase().startsWith("CLEAN")` evaluates to `false`. The function falls back to:
     ```typescript
     const reason = reply.replace(/^REJECT:\s*/i, "").trim() || "Content violated safety guidelines";
     return { isClean: false, reason };
     ```
   - **It fails closed.**

5. **Classifier says "unsafe" (or "REJECT: <reason>")**:
   - Evaluated at lines 123–128 (text) and 179–184 (image):
     ```typescript
     if (reply.toUpperCase().startsWith("CLEAN")) {
       return { isClean: true };
     }

     const reason = reply.replace(/^REJECT:\s*/i, "").trim() || "Content violated safety guidelines";
     return { isClean: false, reason };
     ```
   - Caller checks `if (!textMod.isClean)` (line 258) or `if (!imageMod.isClean)` (line 354). If not clean:
     ```typescript
     if (attachmentPath) {
       await serviceClient.storage.from("chat-pending").remove([attachmentPath]);
     }
     return new Response(
       JSON.stringify({ success: false, reason: textMod.reason || "Message was rejected by moderation" }),
       { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
     );
     ```

### Database Insert & Storage Promotion Verification

- **Storage Promotion (`chat-pending` -> `chat-attachments`)**: Only executed at lines 364–370, which is reached **strictly after** both text moderation (lines 256–267) and attachment moderation (lines 273–361) have evaluated to `isClean === true`.
- **Database Insert (`chat_messages`)**: Only executed at lines 388–399 using `serviceClient.from("chat_messages").insert(...)`.
- **Conclusion**: There is **no execution path** that inserts into `chat_messages` or promotes a file to `chat-attachments` without explicit moderation approval.

---

## A2. Prompt Delimiting & Exact Templates

### Text Moderation Prompt
- **Source**: [`supabase/functions/send-chat-message/index.ts#L97`](file:///supabase/functions/send-chat-message/index.ts#L97)
- **Template**:
  ```typescript
  const prompt = `Is this message toxic, harassing, or harmful? Respond with only CLEAN or REJECT: <reason>\n\nMessage: "${text}"`;
  ```
- **Delimiting/Escaping Analysis**: **NOT DELIMITED / NOT ESCAPED**. The user-supplied `text` is interpolated directly into a JavaScript template literal wrapped only in literal double quotes `"${text}"`. Quotes, newlines, and prompt-injection instructions inside `text` are not escaped or placed within isolated data tags.

### Image Moderation Prompt
- **Source**: [`supabase/functions/send-chat-message/index.ts#L144-L165`](file:///supabase/functions/send-chat-message/index.ts#L144-L165)
- **Template**:
  ```typescript
  const prompt =
    "Evaluate this image for harmful, explicit, adult, violent, or dangerous content. Respond with only CLEAN or REJECT: <reason>.";
  ```
- **Payload Structure**: Image data is passed as a structured object:
  ```json
  "parts": [
    { "text": prompt },
    { "inline_data": { "mime_type": mimeType, "data": base64Data } }
  ]
  ```

### AI Tutor Chat System Prompt & Turn Structure
- **Source**: [`supabase/functions/ai-tutor-chat/index.ts#L249`](file:///supabase/functions/ai-tutor-chat/index.ts#L249)
- **System Prompt Template**:
  ```typescript
  const systemPrompt = `You are Alphadex's AI study guide. This learner's interests: ${topicsText}. They've recently engaged with: ${titlesText}. Give encouraging, concise, educational guidance that references their actual learning activity where relevant — don't just answer generically. Format your response using clean markdown — use **bold** for key terms, ## headings only when organizing a genuinely multi-part answer, and - bullet points for lists. Do not wrap your entire response in a code block.`;
  ```
- **Delimiting/Escaping Analysis**: `topicsText` and `titlesText` are derived from the database (`interests.topic` and `content_items.title`) and interpolated directly via `${topicsText}` and `${titlesText}` without escaping or isolation tags.
- **User Turn Handling**:
  - In Gemini (`callGemini`, lines 85–90): `system_instruction.parts: [{ text: systemPrompt }]`, with conversation history and the new user message appended as separate turn objects: `{ role: "user", parts: [{ text: userMessage }] }`.
  - In Groq (`callGroq`, lines 120–125): `[{ role: "system", content: systemPrompt }, ...history, { role: "user", content: userMessage }]`.

### Study Plan Generator Prompt
- **Source**: [`supabase/functions/generate-study-plan/index.ts#L130-L151`](file:///supabase/functions/generate-study-plan/index.ts#L130-L151)
- **Template**:
  ```typescript
  const prompt = `You are Alphadex's intelligent study curriculum planner.
  Learner's topics: ${topicsText}.
  Recent activity/interests: ${titlesText}.

  Today's date is ${todayStr}.
  Generate a structured study schedule for the next ${daysAhead} days. Propose 1 or 2 focused study sessions per day.
  Each session must have:
  - title: concise, engaging session goal (e.g. "Deep dive into Neural Attention Mechanisms")
  - topic: one of the learner's topics or a relevant sub-topic
  - scheduled_date: string in "YYYY-MM-DD" format starting from tomorrow or today and spreading across the next ${daysAhead} days
  - duration_minutes: integer between 20 and 90 (e.g. 30, 45, 60)

  CRITICAL REQUIREMENT: Return ONLY a valid JSON array of objects with keys: "title", "topic", "scheduled_date", "duration_minutes".
  Do NOT return any other text, markdown explanations, or preamble. Return purely JSON like:
  [
    {
      "title": "Introduction to Linear Algebra for ML",
      "topic": "Mathematics",
      "scheduled_date": "${todayStr}",
      "duration_minutes": 45
    }
  ]`;
  ```

---

## A3. `confirm-upload` & `get-upload-url` Verification & Quotas

**Source Files**:
- [`supabase/functions/get-upload-url/index.ts`](file:///supabase/functions/get-upload-url/index.ts)
- [`supabase/functions/confirm-upload/index.ts`](file:///supabase/functions/confirm-upload/index.ts)

### `confirm-upload` Verifications
- **Object Existence (HEAD / GET)**: **NO**. `AwsClient` is not imported or used. No call is made to Cloudflare R2 / S3.
- **Size Verification (HEAD / metadata)**: **NO**. It directly trusts `fileSizeBytes` provided in the client request body (line 67).
- **Key Prefix Verification**: **NO**. It does not verify that `r2Key` starts with `${user.id}/`.
- **Owner Verification**: It assigns `user_id: user.id` based on `userClient.auth.getUser()`, but does not verify ownership of the underlying R2 object key.
- **Content Type Verification**: **NO**. It takes `fileType || "application/octet-stream"` from the client body (line 68).

### `get-upload-url` Validations & Quota Mechanics
- **Requested Size Validation**: Validates `typeof fileSizeBytes === "number" && fileSizeBytes > 0` (line 64). Checks cumulative quota `currentUsage + fileSizeBytes > MAX_STORAGE_BYTES` (5 GB, lines 84–97). Does not check per-file upper limits.
- **Requested Type Validation**: **NO**. `fileType` is extracted from the body (line 62) but never inspected or validated.
- **Quota Check Atomicity**: **Sum-then-issue (Non-Atomic)**. Queries existing rows in `user_files` (`select("file_size_bytes").eq("user_id", user.id)`), sums them in memory, and issues the signed URL (lines 72–96). It does not create a database reservation lock or row. Concurrent requests can race (TOCTOU) and exceed the 5 GB quota.
- **Presigned URL Expiry**: **NOT DETERMINED**. `aws.sign(new Request(endpoint, { method: "PUT" }), { aws: { signQuery: true } })` (lines 123–125) does not specify an expiration parameter (`aws.sign` / AWS SigV4 default is 86,400 seconds / 24 hours).
- **Cleanup of Unconfirmed Objects**: **NONE**. No S3 lifecycle rules, cron jobs, or database reconciliation routines exist in the repository to clean up unconfirmed R2 objects.

---

## A4. Row Level Security (RLS) & Service-Role Client Audit

**Source File**: [`supabase/migrations/0001_init.sql`](file:///supabase/migrations/0001_init.sql)

### RLS Policies Declared in Versioned Migrations

| Table | RLS Enabled | Policy Name | Command | Target Role | USING / WITH CHECK Clause |
|:---|:---:|:---|:---:|:---:|:---|
| `profiles` | YES (L17) | "Users can view their own profile" | `SELECT` | public/all | `USING (auth.uid() = id)` |
| `profiles` | YES (L17) | "Users can update their own profile" | `UPDATE` | public/all | `USING (auth.uid() = id)` |
| `interests` | YES (L51) | "Users manage their own interests" | `ALL` | public/all | `USING (auth.uid() = user_id)` |
| `followed_channels`| YES (L66) | "Users manage their own followed channels" | `ALL` | public/all | `USING (auth.uid() = user_id)` |
| `content_items` | YES (L89) | "Authenticated users can read content" | `SELECT` | public/all | `USING (auth.role() = 'authenticated')` |
| `user_actions` | YES (L106) | "Users manage their own actions" | `ALL` | public/all | `USING (auth.uid() = user_id)` |
| `feed_cache` | YES (L120) | "Users can only read their own feed" | `SELECT` | public/all | `USING (auth.uid() = user_id)` |
| `chat_history` | YES (L139) | "Users manage their own chat history" | `ALL` | public/all | `USING (auth.uid() = user_id)` |

*Note on Missing Table DDLs*: The tables `chat_messages`, `user_files`, and `study_schedule_items` are referenced in edge functions and client features, but their `CREATE TABLE` and RLS definitions are **not present** in `supabase/migrations/0001_init.sql` (the only migration in the repo).

### Confirmation of Client Write Policies
- `feed_cache`: **CONFIRMED NO CLIENT INSERT/UPDATE**. Only has `SELECT` using `auth.uid() = user_id` (L122–123). Comment explicitly confirms: *"Only server-side (service role...) writes to this table, so there is intentionally NO insert/update policy for regular users here."*
- `chat_messages`: **CONFIRMED NO CLIENT INSERT/UPDATE** in version control. All insertions are performed server-side by `send-chat-message` using `serviceClient`.

### Service-Role Client Usage Audit

| Function | Lines | Target Resources | Rationale |
|:---|:---|:---|:---|
| `supabase/functions/ai-tutor-chat/index.ts` | 174–177, 303–314 | `chat_history` | Inserts verified user and assistant message rows. |
| `supabase/functions/feed-rank/index.ts` | 262–265, 316–358, 415–418 | `content_items`, `feed_cache` | Ingests external YouTube/News records into shared catalog `content_items` (where users cannot write) and writes pre-computed feeds into `feed_cache`. |
| `supabase/functions/generate-study-plan/index.ts` | 56–70, 250–255 | `study_schedule_items` | Inserts generated study plan sessions on behalf of authenticated user. |
| `supabase/functions/search-content/index.ts` | 91–94, 55–60 | `content_items` | Executes Postgres full-text search against shared `content_items`. |
| `supabase/functions/send-chat-message/index.ts` | 213–216, 260–385, 388–399 | Storage (`chat-pending`, `chat-attachments`), `chat_messages` | Downloads quarantined attachments, deletes rejected files, promotes verified files to `chat-attachments`, and inserts clean messages into `chat_messages`. |

---

## A5. Google OAuth Flow & PKCE Verification

**Source Files**:
- [`src/features/auth/api.ts#L62-L98`](file:///src/features/auth/api.ts#L62-L98)
- [`src/lib/supabase.ts#L17-L25`](file:///src/lib/supabase.ts#L17-L25)

### Verification
**Does the Google OAuth flow use PKCE? NO.**

### Evidence & Implementation
```typescript
// src/features/auth/api.ts
export async function signInWithGoogle() {
  const redirectTo = Linking.createURL("auth-callback", { scheme: "alphadex" });

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error) throw error;

  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  if (res.type === "success" && res.url) {
    const params = parseUrlParams(res.url);
    const { access_token, refresh_token } = params;

    if (access_token && refresh_token) {
      const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
        access_token,
        refresh_token,
      });
      if (sessionError) throw sessionError;
      return sessionData;
    }
  ...
```

- **Protocol Flow**: The flow parses `access_token` and `refresh_token` directly from the URL hash fragment (`#access_token=...&refresh_token=...`) via `parseUrlParams` (lines 44–60) and manually passes them to `supabase.auth.setSession()`.
- **Absence of PKCE**: Neither `flowType: 'pkce'` is configured, nor is an authorization code returned or exchanged via `supabase.auth.exchangeCodeForSession(code)`.

---

## A6. Ranking Engine (`scoring.ts` & `feed-rank/index.ts`)

**Source Files**:
- [`src/features/feed/scoring.ts`](file:///src/features/feed/scoring.ts)
- [`supabase/functions/feed-rank/index.ts`](file:///supabase/functions/feed-rank/index.ts)

### Formula & Constants
```typescript
const RECENCY_HALF_LIFE_HOURS = 48;

let score = 0;

// 1. Recency Decay
if (item.published_at) {
  const ageHours = (Date.now() - new Date(item.published_at).getTime()) / (1000 * 60 * 60);
  const recencyScore = Math.pow(0.5, ageHours / RECENCY_HALF_LIFE_HOURS);
  score += recencyScore * 40;
}

// 2. Followed Channel Match
if (item.channel_id && followedChannelIds.has(item.channel_id)) {
  score += 30;
  // 3. Channel Priority (1-5, default 1)
  const priority = channelPriority.get(item.channel_id) ?? 1;
  score += priority * 4;
}

// 4. Topic Keyword Match
const haystack = `${item.title} ${item.description ?? ""}`.toLowerCase();
const matchedTopics = interestTopics.filter((topic) => haystack.includes(topic));
score += matchedTopics.length * 8;

// 5. Past Engagement
if (item.channel_id && likedChannelIds.has(item.channel_id)) {
  score += 6;
}

return Math.round(score * 100) / 100;
```

### Invariant Checks & Behavioral Differences from $S = 40 \cdot 0.5^{(\Delta t / 48)} + 30F + 4P + 8M + 6E$
1. **Age Clamp**: **MISSING**. There is **no `Math.max(0, ageHours)`**. If `published_at` is in the future due to clock drift or scheduled release, `ageHours < 0`, causing $0.5^{\text{negative}} > 1$ and inflating the recency score beyond 40 points.
2. **Priority Coupling ($P$)**: The $+4P$ boost is nested inside `if (item.channel_id && followedChannelIds.has(item.channel_id))`. Unlike the independent $4P$ term in the mathematical prompt, priority scaling is strictly zero if $F = 0$.
3. **Keyword Matching Rules ($M$)**:
   - **Normalization**: Only `.toLowerCase()` on the concatenated string `${item.title} ${item.description ?? ""}`.
   - **Word Boundaries**: **NONE**. Uses `String.prototype.includes(topic)`. Substrings inside unrelated words (e.g., topic `"art"` matching `"smart"` or `"article"`) trigger the match.
   - **Distinct Matches**: Evaluates distinct topic entries in `interestTopics`. Does not count multiple occurrences of the same keyword within a single item.
4. **Tie-Breaker**: **NONE**. Sorted via `.sort((a, b) => b.score - a.score)`. If scores are identical, the order is non-deterministic / engine-dependent.
5. **Candidate Pool Filter** (`feed-rank/index.ts#L322-L371`):
   - Fetches up to 300 items where `channel_id in (followedChannelIds)` ordered by `published_at DESC`.
   - Fetches up to 300 items where `title.ilike.%topic%` OR `description.ilike.%topic%` for each topic.
   - Deduplicates candidate items by `id` via a Map (maximum candidate pool: 600 items).
   - After scoring, slices top 50 (`MAX_ITEMS_RETURNED = 50`).

---

## A7. Rate Limiting, Audit Logging, Payloads & Provider Fallbacks

### Rate Limiting
- **Edge Functions**: **NONE**. There is no IP/token bucket, Redis, or database rate-limiting in any Edge Function.
- **Feed Cache**: 30-minute TTL (`FEED_CACHE_TTL_MINUTES = 30`), but bypassed completely whenever `forceRefresh: true` is sent.

### Audit Logging of Moderation Decisions
- **NONE**. Moderation rejections delete the quarantined file and return an error message to the client. No row is written to any moderation or audit log table.

### Retention & Deletion Code
- Quarantined files rejected during moderation are immediately deleted from `chat-pending`.
- `delete-file` Edge Function deletes files from Cloudflare R2 and removes records from `user_files`.
- Relational cascading deletion (`ON DELETE CASCADE`) is configured on `auth.users` profile relationships.
- **No scheduled deletion, TTL purging, or unconfirmed object cleanup exists.**

### LLM Payload Minimization
- **`send-chat-message`**: Only user text or base64 image data is transmitted. No user metadata, account IDs, or emails are included.
- **`ai-tutor-chat`**:
  - Transmits comma-separated list of interest topics (`interests.topic`).
  - Transmits titles of up to 10 recently liked/saved items (`content_items.title`).
  - Transmits last 10 messages from `chat_history` (`role` and `content`).
  - Transmits current user message.
  - No user identifiers, names, or emails are sent.

### Configured Providers, Model Aliases, Fallbacks & Timeouts

| Subsystem | Primary Provider & Model | Fallback Provider & Model | Timeout |
|:---|:---|:---|:---|
| Moderation (`send-chat-message`) | Google Gemini (`gemini-flash-latest`) | None (fails closed) | None configured |
| AI Tutor (`ai-tutor-chat`) | Google Gemini (`gemini-pro-latest`) | Groq (`openai/gpt-oss-20b`) | 15,000 ms (`REQUEST_TIMEOUT_MS = 15000`) |
| Study Planner (`generate-study-plan`)| Google Gemini (`gemini-pro-latest`) | None | 15,000 ms (`REQUEST_TIMEOUT_MS = 15000`) |

---

## A8. Per-Learner Session Call Profile

For a typical session performing:
1. Open Feed
2. Search (1 query)
3. Send AI Tutor message (1 message)
4. Send Chat message (1 text message)

| Metric | Cache Hit (Feed < 30m) | Cache Miss / Initial Feed Load | Explanation |
|:---|:---:|:---:|:---|
| **Edge Function Invocations** | **4** | **4** | 1 `feed-rank` + 1 `search-content` + 1 `ai-tutor-chat` + 1 `send-chat-message` |
| **YouTube `search.list` Calls** | **0** | **$C + T$** | Cache hit reads `feed_cache`. Cache miss calls `search.list` for each of $C$ followed channels + $T$ interest topics. |
| **LLM Provider API Calls** | **2** | **2** | 1 to `gemini-pro-latest` (Tutor) + 1 to `gemini-flash-latest` (Chat text moderation). (+1 Groq if Tutor fails; +1 Flash if Chat has image/PDF). |
| **Supabase Realtime Messages** | **1** | **1** | 1 Postgres CDC `INSERT` on `chat_messages` broadcast to room subscribers. |

---

## A9. Dependency Versions, Test Suite Results & TypeScript Status

### Dependency Versions

| Component | Source / File | Configured Version | Resolved / Installed Version |
|:---|:---|:---|:---|
| **Expo** | `package.json` | `~57.0.32` | `57.0.32` |
| **React Native** | `package.json` | `0.86.3` | `0.86.3` |
| **Expo Router** | `package.json` | `~57.0.30` | `57.0.30` |
| **Jest** | `package.json` | `^29.7.0` | `29.7.0` (with `jest-expo@57.0.6`) |
| **Deno std** | `supabase/functions/*/index.ts` | `std@0.224.0` | `0.224.0` |
| **Supabase JS (Client)** | `package.json` | `^2.110.2` | `2.110.6` |
| **Supabase JS (Deno)** | `supabase/functions/*/index.ts` | `esm.sh/@supabase/supabase-js@2`| `2.x` |

### Jest Test Suite & Coverage (`npx jest --coverage`)
- **Status**: PASSED (`PASS src/features/feed/__tests__/scoring.test.ts`)
- **Test Suites**: 1 passed, 1 total
- **Tests**: 5 passed, 5 total
- **Execution Time**: 21.973 s
- **Coverage Summary**:
  - `% Stmts`: **85.00%**
  - `% Branch`: **85.71%**
  - `% Funcs`: **40.00%**
  - `% Lines`: **85.00%**
  - Uncovered Lines: Lines 74–76 in `src/features/feed/scoring.ts` (`rankFeed` wrapper function).

### TypeScript Status (`npx tsc --noEmit`)
- **Status**: PASSED
- **Exit Code**: `0`
- **Error Count**: `0` errors across entire workspace.

