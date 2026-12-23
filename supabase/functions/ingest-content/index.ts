// supabase/functions/ingest-content/index.ts
// Scheduled / service-role-only content ingestion worker.
// Fetches each DISTINCT followed channel and interest topic ONCE, filters YouTube Shorts,
// upserts into content_items without duplicates, and logs every source run in ingestion_runs.
//
// Deploy with: npx supabase@latest functions deploy ingest-content
// Auth: Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY> (strictly restricted to service_role)
// Optional secrets: YOUTUBE_API_KEY, NEWSAPI_KEY (missing key logs error & skips that source)

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const FETCH_TIMEOUT_MS = 12000;
const MAX_TOPICS_PER_RUN = 25;
const MAX_CHANNELS_PER_RUN = 50;

const TOPIC_QUERY_MAP: Record<string, string> = {
  ai: "Artificial Intelligence Machine Learning",
  cs: "Computer Science",
  math: "Mathematics",
  tech: "Technology",
  physics: "Physics",
  finance: "Finance",
  business: "Business Entrepreneurship",
  biology: "Biology",
  art: "Art Design",
  literature: "Literature",
  history: "History",
  geography: "Geography",
  music: "Music Theory",
  photography: "Photography",
  health: "Health Wellness",
};

function expandTopicForSearch(topic: string): string {
  const key = topic.trim().toLowerCase();
  return TOPIC_QUERY_MAP[key] ?? topic.trim();
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseIsoDurationToSeconds(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || "0", 10);
  const minutes = parseInt(match[2] || "0", 10);
  const seconds = parseInt(match[3] || "0", 10);
  return hours * 3600 + minutes * 60 + seconds;
}

function formatDurationSeconds(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`;
}

async function filterShorts(
  apiKey: string,
  rows: any[]
): Promise<{ rows: any[]; detailCalls: number }> {
  if (rows.length === 0) return { rows: [], detailCalls: 0 };
  const videoIds = Array.from(
    new Set(rows.map((r) => r.external_id).filter(Boolean))
  ) as string[];
  if (videoIds.length === 0) return { rows: [], detailCalls: 0 };

  const detailsMap = new Map<string, { duration: string; channelTitle?: string }>();
  let detailCalls = 0;

  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    detailCalls++;
    const videosUrl = `https://www.googleapis.com/youtube/v3/videos?key=${apiKey}&id=${batch.join(
      ","
    )}&part=contentDetails,snippet`;
    const res = await fetchWithTimeout(videosUrl);
    if (!res.ok) {
      throw new Error(`YouTube videos.list failed (${res.status}): ${res.statusText}`);
    }
    const data = await res.json();
    for (const item of data.items ?? []) {
      const durationIso = item.contentDetails?.duration ?? "";
      const seconds = parseIsoDurationToSeconds(durationIso);
      if (seconds > 60) {
        detailsMap.set(item.id, {
          duration: formatDurationSeconds(seconds),
          channelTitle: item.snippet?.channelTitle ?? undefined,
        });
      }
    }
  }

  const filtered = rows
    .filter((r) => detailsMap.has(r.external_id))
    .map((r) => {
      const detail = detailsMap.get(r.external_id)!;
      return {
        ...r,
        metadata: {
          ...(r.metadata ?? {}),
          duration: detail.duration,
          ...(detail.channelTitle ? { channel_title: detail.channelTitle } : {}),
        },
      };
    });

  return { rows: filtered, detailCalls };
}

async function getUploadsPlaylistId(
  channelId: string,
  apiKey: string
): Promise<{ playlistId: string; extraUnits: number }> {
  if (channelId.startsWith("UC")) {
    return { playlistId: "UU" + channelId.slice(2), extraUnits: 0 };
  }
  try {
    const url = `https://www.googleapis.com/youtube/v3/channels?key=${apiKey}&id=${encodeURIComponent(
      channelId
    )}&part=contentDetails`;
    const res = await fetchWithTimeout(url);
    if (res.ok) {
      const data = await res.json();
      const pId = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
      if (pId) return { playlistId: pId, extraUnits: 1 };
    }
  } catch {
    // Fall back to channelId
  }
  return { playlistId: channelId, extraUnits: 1 };
}

function dedupeRows(rows: any[]): any[] {
  const map = new Map<string, any>();
  for (const r of rows) {
    if (r?.source && r?.external_id) {
      map.set(`${r.source}::${r.external_id}`, r);
    }
  }
  return Array.from(map.values());
}

async function logRun(
  service: ReturnType<typeof createClient>,
  entry: {
    source: string;
    started_at: string;
    rows: number;
    error: string | null;
    metadata: Record<string, unknown>;
  }
) {
  try {
    await service.from("ingestion_runs").insert({
      source: entry.source,
      started_at: entry.started_at,
      finished_at: new Date().toISOString(),
      rows: entry.rows,
      error: entry.error,
      metadata: entry.metadata,
    });
  } catch {
    // Do not mask ingestion response if audit log write fails
  }
}

async function ingestYouTubeChannels(
  service: ReturnType<typeof createClient>,
  channelIds: string[]
) {
  const startedAt = new Date().toISOString();
  const apiKey = Deno.env.get("YOUTUBE_API_KEY");
  const errors: string[] = [];
  let upserted = 0;
  let quotaUnits = 0;
  const targets = channelIds.slice(0, MAX_CHANNELS_PER_RUN);

  if (!apiKey) {
    const msg = "YOUTUBE_API_KEY not configured";
    await logRun(service, {
      source: "youtube_channels",
      started_at: startedAt,
      rows: 0,
      error: msg,
      metadata: { requested: targets.length, skipped: true },
    });
    return { source: "youtube_channels", rows: 0, error: msg, quota_units: 0 };
  }

  for (const channelId of targets) {
    try {
      const { playlistId, extraUnits } = await getUploadsPlaylistId(channelId, apiKey);
      quotaUnits += extraUnits + 1; // playlistItems.list = 1 unit

      const url = `https://www.googleapis.com/youtube/v3/playlistItems?key=${apiKey}&playlistId=${encodeURIComponent(
        playlistId
      )}&part=snippet&maxResults=10`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        errors.push(`channel ${channelId}: HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();

      const rawRows = (json.items ?? [])
        .map((v: any) => ({
          source: "youtube",
          external_id: v.snippet?.resourceId?.videoId,
          title: v.snippet?.title,
          description: v.snippet?.description ?? null,
          thumbnail_url: v.snippet?.thumbnails?.medium?.url ?? null,
          channel_id: channelId,
          published_at: v.snippet?.publishedAt ?? null,
          metadata: v.snippet?.channelTitle
            ? { channel_title: v.snippet.channelTitle }
            : {},
        }))
        .filter((r: any) => r.external_id && r.title);

      if (rawRows.length > 0) {
        const { rows: nonShortRows, detailCalls } = await filterShorts(apiKey, rawRows);
        quotaUnits += detailCalls;
        const uniqueRows = dedupeRows(nonShortRows);
        if (uniqueRows.length > 0) {
          const { error: upsertErr } = await service
            .from("content_items")
            .upsert(uniqueRows, { onConflict: "source,external_id" });
          if (upsertErr) {
            errors.push(`channel ${channelId} upsert: ${upsertErr.message}`);
          } else {
            upserted += uniqueRows.length;
          }
        }
      }
    } catch (err) {
      errors.push(
        `channel ${channelId}: ${err instanceof Error ? err.message : "unknown error"}`
      );
    }
  }

  const errorText = errors.length > 0 ? errors.join("; ").slice(0, 2000) : null;
  await logRun(service, {
    source: "youtube_channels",
    started_at: startedAt,
    rows: upserted,
    error: errorText,
    metadata: { channels_attempted: targets.length, quota_units: quotaUnits },
  });
  return {
    source: "youtube_channels",
    rows: upserted,
    error: errorText,
    quota_units: quotaUnits,
  };
}

async function ingestYouTubeTopics(
  service: ReturnType<typeof createClient>,
  topics: string[]
) {
  const startedAt = new Date().toISOString();
  const apiKey = Deno.env.get("YOUTUBE_API_KEY");
  const errors: string[] = [];
  let upserted = 0;
  let quotaUnits = 0;
  const targets = topics.slice(0, MAX_TOPICS_PER_RUN);

  if (!apiKey) {
    const msg = "YOUTUBE_API_KEY not configured";
    await logRun(service, {
      source: "youtube_topics",
      started_at: startedAt,
      rows: 0,
      error: msg,
      metadata: { requested: targets.length, skipped: true },
    });
    return { source: "youtube_topics", rows: 0, error: msg, quota_units: 0 };
  }

  for (const topic of targets) {
    try {
      const searchQuery = expandTopicForSearch(topic);
      quotaUnits += 100; // search.list = 100 units

      const url = `https://www.googleapis.com/youtube/v3/search?key=${apiKey}&q=${encodeURIComponent(
        searchQuery
      )}&part=snippet&order=relevance&maxResults=10&type=video&videoCategoryId=27`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) {
        errors.push(`topic ${topic}: HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();

      const rawRows = (json.items ?? [])
        .map((v: any) => ({
          source: "youtube",
          external_id: v.id?.videoId,
          title: v.snippet?.title,
          description: v.snippet?.description ?? null,
          thumbnail_url: v.snippet?.thumbnails?.medium?.url ?? null,
          channel_id: v.snippet?.channelId ?? null,
          published_at: v.snippet?.publishedAt ?? null,
          metadata: {
            matchedTopic: topic,
            ...(v.snippet?.channelTitle ? { channel_title: v.snippet.channelTitle } : {}),
          },
        }))
        .filter((r: any) => r.external_id && r.title);

      if (rawRows.length > 0) {
        const { rows: nonShortRows, detailCalls } = await filterShorts(apiKey, rawRows);
        quotaUnits += detailCalls;
        const uniqueRows = dedupeRows(nonShortRows);
        if (uniqueRows.length > 0) {
          const { error: upsertErr } = await service
            .from("content_items")
            .upsert(uniqueRows, { onConflict: "source,external_id" });
          if (upsertErr) {
            errors.push(`topic ${topic} upsert: ${upsertErr.message}`);
          } else {
            upserted += uniqueRows.length;
          }
        }
      }
    } catch (err) {
      errors.push(
        `topic ${topic}: ${err instanceof Error ? err.message : "unknown error"}`
      );
    }
  }

  const errorText = errors.length > 0 ? errors.join("; ").slice(0, 2000) : null;
  await logRun(service, {
    source: "youtube_topics",
    started_at: startedAt,
    rows: upserted,
    error: errorText,
    metadata: { topics_attempted: targets.length, quota_units: quotaUnits },
  });
  return {
    source: "youtube_topics",
    rows: upserted,
    error: errorText,
    quota_units: quotaUnits,
  };
}

async function ingestNews(
  service: ReturnType<typeof createClient>,
  topics: string[]
) {
  const startedAt = new Date().toISOString();
  const apiKey = Deno.env.get("NEWSAPI_KEY");
  const errors: string[] = [];
  let upserted = 0;
  let requests = 0;
  const targets = topics.slice(0, MAX_TOPICS_PER_RUN);

  if (!apiKey) {
    const msg = "NEWSAPI_KEY not configured";
    await logRun(service, {
      source: "news",
      started_at: startedAt,
      rows: 0,
      error: msg,
      metadata: { requested: targets.length, skipped: true },
    });
    return { source: "news", rows: 0, error: msg, requests: 0 };
  }

  for (const topic of targets) {
    try {
      const searchQuery = expandTopicForSearch(topic);
      requests++;
      const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(
        searchQuery
      )}&sortBy=publishedAt&pageSize=10&apiKey=${apiKey}`;
      const res = await fetchWithTimeout(url, {
        headers: { "User-Agent": "alphadex-v2/1.0" },
      });
      if (!res.ok) {
        errors.push(`news ${topic}: HTTP ${res.status}`);
        continue;
      }
      const json = await res.json();

      const rawRows = (json.articles ?? [])
        .filter((a: any) => a?.title && a.title !== "[Removed]" && a?.url)
        .map((a: any) => ({
          source: "news",
          external_id: a.url,
          title: a.title,
          description: a.description ?? null,
          thumbnail_url: a.urlToImage ?? null,
          channel_id: a.source?.id ?? a.source?.name ?? null,
          published_at: a.publishedAt ?? null,
          metadata: {
            matchedTopic: topic,
            ...(a.source?.name ? { source_name: a.source.name } : {}),
            ...(a.author ? { author: a.author } : {}),
          },
        }));

      const uniqueRows = dedupeRows(rawRows);
      if (uniqueRows.length > 0) {
        const { error: upsertErr } = await service
          .from("content_items")
          .upsert(uniqueRows, { onConflict: "source,external_id" });
        if (upsertErr) {
          errors.push(`news ${topic} upsert: ${upsertErr.message}`);
        } else {
          upserted += uniqueRows.length;
        }
      }
    } catch (err) {
      errors.push(
        `news ${topic}: ${err instanceof Error ? err.message : "unknown error"}`
      );
    }
  }

  const errorText = errors.length > 0 ? errors.join("; ").slice(0, 2000) : null;
  await logRun(service, {
    source: "news",
    started_at: startedAt,
    rows: upserted,
    error: errorText,
    metadata: { topics_attempted: targets.length, newsapi_requests: requests },
  });
  return {
    source: "news",
    rows: upserted,
    error: errorText,
    requests,
  };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const runStart = Date.now();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(
        JSON.stringify({ success: false, reason: "Server misconfiguration" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Strict service_role-only gate (constant-time compare)
    const authHeader = req.headers.get("Authorization") ?? "";
    const expected = `Bearer ${supabaseServiceKey}`;
    if (!authHeader || !timingSafeEqual(authHeader, expected)) {
      return new Response(
        JSON.stringify({
          success: false,
          reason: "Unauthorized: ingest-content is restricted to service_role",
        }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const mode =
      body?.mode === "channels" || body?.mode === "topics" || body?.mode === "news"
        ? body.mode
        : "all";

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch DISTINCT topics & followed channel IDs ONCE each
    const [interestsRes, followsRes] = await Promise.all([
      serviceClient.from("interests").select("topic"),
      serviceClient.from("followed_channels").select("channel_id"),
    ]);

    const overrideTopics = Array.isArray(body?.topics)
      ? body.topics.map((t: any) => String(t).trim().toLowerCase()).filter(Boolean)
      : null;
    const overrideChannels = Array.isArray(body?.channelIds)
      ? body.channelIds.map((c: any) => String(c).trim()).filter(Boolean)
      : null;

    const distinctTopics: string[] = overrideTopics ?? Array.from(
      new Set(
        (interestsRes.data ?? [])
          .map((i: any) => String(i.topic ?? "").trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const distinctChannels: string[] = overrideChannels ?? Array.from(
      new Set(
        (followsRes.data ?? [])
          .map((f: any) => String(f.channel_id ?? "").trim())
          .filter(Boolean)
      )
    );

    const tasks: Promise<any>[] = [];
    if (mode === "all" || mode === "channels") {
      tasks.push(ingestYouTubeChannels(serviceClient, distinctChannels));
    }
    if (mode === "all" || mode === "topics") {
      tasks.push(ingestYouTubeTopics(serviceClient, distinctTopics));
    }
    if (mode === "all" || mode === "news") {
      tasks.push(ingestNews(serviceClient, distinctTopics));
    }

    // Run independently so one failed source never stops the others
    const settled = await Promise.allSettled(tasks);
    const results = settled.map((s) =>
      s.status === "fulfilled"
        ? s.value
        : { source: "unknown", rows: 0, error: String(s.reason) }
    );

    const totalRows = results.reduce((sum, r) => sum + (Number(r.rows) || 0), 0);
    const hasError = results.some((r) => !!r.error);

    return new Response(
      JSON.stringify({
        success: !hasError || totalRows > 0,
        mode,
        distinct_topics: distinctTopics.length,
        distinct_channels: distinctChannels.length,
        total_rows_upserted: totalRows,
        elapsed_ms: Date.now() - runStart,
        results,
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
