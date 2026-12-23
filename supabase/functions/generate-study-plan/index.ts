// supabase/functions/generate-study-plan/index.ts
// Deploy with: supabase functions deploy generate-study-plan
// Requires secrets:
//   GEMINI_API_KEY
//   GROQ_API_KEY
// Injected automatically:
//   SUPABASE_URL, SUPABASE_ANON_KEY

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const REQUEST_TIMEOUT_MS = 15000;
const MAX_STUDY_GOAL_LENGTH = 500; // 500 character study goal cap
const GEMINI_MODEL = "gemini-3.8-flash";
const GROQ_MODEL = "openai/gpt-oss-20b";

function extractGeminiText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((p: any) => !p?.thought && typeof p?.text === "string")
    .map((p: any) => p.text)
    .join("")
    .trim();
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

type StudySession = {
  title: string;
  topic: string;
  scheduled_date: string;
  duration_minutes: number;
};

type ValidatedStudyRow = {
  user_id: string;
  title: string;
  topic: string;
  scheduled_date: string;
  duration_minutes: number;
  completed: false;
  source: "ai";
};

/**
 * Strictly parses and validates model-returned study sessions.
 * Drops invalid items instead of inventing titles, topics, dates, or durations.
 */
function parseAndValidateStudySessions(
  rawText: string,
  userId: string,
  todayStr: string,
  daysAhead: number
): ValidatedStudyRow[] {
  const cleanJson = rawText
    .trim()
    .replace(/^```(?:json)?\n?/i, "")
    .replace(/\n?```$/i, "")
    .trim();

  const parsed = JSON.parse(cleanJson);
  const candidates: unknown = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as any).sessions)
      ? (parsed as any).sessions
      : null;

  if (!Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  const maxAllowedRows = Math.min(daysAhead * 2, 28);
  const todayDate = new Date(`${todayStr}T00:00:00Z`);
  const minTimestamp = todayDate.getTime();
  const maxTimestamp = minTimestamp + (daysAhead + 1) * 24 * 60 * 60 * 1000;

  const validRows: ValidatedStudyRow[] = [];

  for (const raw of candidates) {
    if (validRows.length >= maxAllowedRows) break;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;

    const item = raw as Partial<StudySession>;

    const title = typeof item.title === "string" ? item.title.trim() : "";
    if (!title || title.length > 200) continue;

    const topic = typeof item.topic === "string" ? item.topic.trim() : "";
    if (!topic || topic.length > 100) continue;

    if (
      typeof item.scheduled_date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(item.scheduled_date)
    ) {
      continue;
    }
    const candidateDate = new Date(`${item.scheduled_date}T00:00:00Z`);
    if (
      isNaN(candidateDate.getTime()) ||
      candidateDate.toISOString().slice(0, 10) !== item.scheduled_date ||
      candidateDate.getTime() < minTimestamp ||
      candidateDate.getTime() > maxTimestamp
    ) {
      continue;
    }

    if (
      typeof item.duration_minutes !== "number" ||
      !Number.isInteger(item.duration_minutes) ||
      item.duration_minutes < 20 ||
      item.duration_minutes > 90
    ) {
      continue;
    }

    validRows.push({
      user_id: userId,
      title,
      topic,
      scheduled_date: item.scheduled_date,
      duration_minutes: item.duration_minutes,
      completed: false,
      source: "ai",
    });
  }

  return validRows;
}

async function callGeminiStudyPlan(
  prompt: string,
  apiKey: string
): Promise<{ rawText: string; model: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Gemini API status ${res.status}: ${errBody.slice(0, 150)}`);
  }

  const data = await res.json();
  const rawText = extractGeminiText(data);
  if (!rawText) {
    throw new Error("Gemini returned empty curriculum response");
  }

  return { rawText, model: data.modelVersion || GEMINI_MODEL };
}

async function callGroqStudyPlan(
  prompt: string,
  apiKey: string
): Promise<{ rawText: string; model: string }> {
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        {
          role: "system",
          content:
            'Return ONLY a valid JSON object of the form {"sessions": [...]} where each item has keys "title", "topic", "scheduled_date" (YYYY-MM-DD), and "duration_minutes" (integer 20-90).',
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 2048,
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Groq API status ${res.status}: ${errBody.slice(0, 150)}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("Groq returned empty curriculum response");
  }

  return { rawText: content, model: data.model || GROQ_MODEL };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, reason: "Missing Authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");

    if (!supabaseUrl || !supabaseAnonKey) {
      return new Response(
        JSON.stringify({ success: false, reason: "Server configuration missing" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, reason: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const daysAhead = Math.min(Math.max(Number(body.daysAhead) || 7, 1), 14);
    const goalText = typeof body.goal === "string" ? body.goal.trim() : "";

    if (goalText.length > MAX_STUDY_GOAL_LENGTH) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: `Study goal exceeds maximum allowed length of ${MAX_STUDY_GOAL_LENGTH} characters.`,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch caller's interests and recent liked/saved user_actions via userClient
    const [interestsRes, actionsRes] = await Promise.all([
      userClient
        .from("interests")
        .select("topic")
        .eq("user_id", user.id),
      userClient
        .from("user_actions")
        .select("action, created_at, content_items(title)")
        .eq("user_id", user.id)
        .in("action", ["like", "save"])
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const topics: string[] = (interestsRes.data ?? [])
      .map((i: any) => i.topic)
      .filter(Boolean);

    const engagedTitles: string[] = (actionsRes.data ?? [])
      .map((a: any) => a.content_items?.title)
      .filter(Boolean);

    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");
    const groqApiKey = Deno.env.get("GROQ_API_KEY");
    if (!geminiApiKey && !groqApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Neither GEMINI_API_KEY nor GROQ_API_KEY is configured on the server",
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build today's date and date reference
    const today = new Date();
    const todayStr = today.toISOString().split("T")[0];

    const prompt = `You are Alphadex's intelligent study curriculum planner.
The learner context and target goals are delimited in XML tags below:
<learner_interests>
${topics.map((t) => `<topic>${escapeXml(t)}</topic>`).join("\n") || "<topic>Computer Science</topic>"}
</learner_interests>
<recent_engagements>
${engagedTitles.map((t) => `<title>${escapeXml(t)}</title>`).join("\n") || "<title>Foundational Learning</title>"}
</recent_engagements>
<study_goal>
${escapeXml(goalText) || "Build consistent mastery across key topics"}
</study_goal>

Today's date is ${todayStr}.
Generate a structured study schedule for the next ${daysAhead} days. Propose 1 or 2 focused study sessions per day.
Each session must have:
- title: concise, engaging session goal (1-200 chars)
- topic: one of the learner's topics or a relevant sub-topic (1-100 chars)
- scheduled_date: string in "YYYY-MM-DD" format starting from today or tomorrow and spreading across the next ${daysAhead} days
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

    let rowsToInsert: ValidatedStudyRow[] = [];
    let modelUsed: string | null = null;
    let geminiError: string | null = null;
    let groqError: string | null = null;

    // 1. Attempt Gemini (gemini-3.8-flash)
    if (geminiApiKey) {
      try {
        const res = await callGeminiStudyPlan(prompt, geminiApiKey);
        const validated = parseAndValidateStudySessions(
          res.rawText,
          user.id,
          todayStr,
          daysAhead
        );
        if (validated.length > 0) {
          rowsToInsert = validated;
          modelUsed = res.model;
        } else {
          geminiError = "Gemini returned no valid study sessions";
          console.warn("[generate-study-plan] Gemini produced 0 valid rows, trying Groq");
        }
      } catch (err: any) {
        geminiError = err?.message || "Gemini call failed";
        console.warn("[generate-study-plan] Gemini failed, trying Groq:", geminiError);
      }
    } else {
      geminiError = "GEMINI_API_KEY not configured";
    }

    // 2. Fallback to Groq with the exact same strict validation
    if (rowsToInsert.length === 0 && groqApiKey) {
      try {
        const res = await callGroqStudyPlan(prompt, groqApiKey);
        const validated = parseAndValidateStudySessions(
          res.rawText,
          user.id,
          todayStr,
          daysAhead
        );
        if (validated.length > 0) {
          rowsToInsert = validated;
          modelUsed = res.model;
        } else {
          groqError = "Groq returned no valid study sessions";
          console.warn("[generate-study-plan] Groq produced 0 valid rows");
        }
      } catch (err: any) {
        groqError = err?.message || "Groq fallback failed";
        console.error("[generate-study-plan] Groq fallback failed:", groqError);
      }
    } else if (rowsToInsert.length === 0) {
      groqError = "GROQ_API_KEY not configured";
    }

    if (rowsToInsert.length === 0) {
      console.error(`[generate-study-plan] Failed. Gemini: ${geminiError}; Groq: ${groqError}`);
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Couldn't generate a plan, try again",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.info(`[generate-study-plan] Generated ${rowsToInsert.length} valid sessions via model=${modelUsed}`);

    // Insert with user-scoped client (respects RLS)
    const { data: inserted, error: insertError } = await userClient
      .from("study_schedule_items")
      .insert(rowsToInsert)
      .select();

    if (insertError) {
      console.error("Failed to insert study_schedule_items:", insertError);
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Failed to persist study schedule items",
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        items: inserted,
        model: modelUsed,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        reason: err instanceof Error ? err.message : "Internal server error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
