// supabase/functions/generate-study-plan/index.ts
// Deploy with: supabase functions deploy generate-study-plan
// Requires secrets:
//   GEMINI_API_KEY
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
    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: "GEMINI_API_KEY secret is not configured on the server",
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
- title: concise, engaging session goal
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

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro-latest:generateContent?key=${geminiApiKey}`;

    const geminiRes = await fetchWithTimeout(geminiUrl, {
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

    if (!geminiRes.ok) {
      const errBody = await geminiRes.text().catch(() => "");
      console.error("Gemini API error:", geminiRes.status, errBody);
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Couldn't generate a plan, try again",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Gemini returned empty curriculum response",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let parsedItems: StudySession[] = [];
    try {
      const cleanJson = rawText
        .trim()
        .replace(/^```(?:json)?\n?/i, "")
        .replace(/\n?```$/i, "")
        .trim();
      parsedItems = JSON.parse(cleanJson);
      if (!Array.isArray(parsedItems)) {
        parsedItems = [];
      }
    } catch (_err) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Couldn't generate a plan, try again",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (parsedItems.length === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Couldn't generate a plan, try again",
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Strict bounding: cap output rows to at most (daysAhead * 2) sessions, maximum 28
    const maxAllowedRows = Math.min(daysAhead * 2, 28);
    const boundedItems = parsedItems.slice(0, maxAllowedRows);

    const todayDate = new Date(`${todayStr}T00:00:00Z`);
    const minTimestamp = todayDate.getTime();
    const maxTimestamp = minTimestamp + (daysAhead + 1) * 24 * 60 * 60 * 1000;

    // Prepare rows for study_schedule_items
    const rowsToInsert = boundedItems.map((item) => {
      let validDateStr = todayStr;
      if (typeof item.scheduled_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.scheduled_date)) {
        const candidateDate = new Date(`${item.scheduled_date}T00:00:00Z`);
        // Verify real calendar validity and date window bounds
        if (
          !isNaN(candidateDate.getTime()) &&
          candidateDate.toISOString().slice(0, 10) === item.scheduled_date &&
          candidateDate.getTime() >= minTimestamp &&
          candidateDate.getTime() <= maxTimestamp
        ) {
          validDateStr = item.scheduled_date;
        }
      }

      return {
        user_id: user.id,
        title: String(item.title || "Study Session").slice(0, 200),
        topic: String(item.topic || "General").slice(0, 100),
        scheduled_date: validDateStr,
        duration_minutes: Math.max(20, Math.min(Number(item.duration_minutes) || 45, 90)),
        completed: false,
        source: "ai",
      };
    });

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
