// supabase/functions/feed-rank/index.ts
// Deploy with: npx supabase@latest functions deploy feed-rank --remote=bluhvwsfpomsnvwgliir
// DB-only feed ranker: external YouTube / NewsAPI ingestion now runs in `ingest-content`
// on a scheduled Supabase Cron job so user feed requests are fast and never burn API quota.
// Rollback backup of the previous ingest-on-demand version is stored in:
//   backups/phase1_rollback/feed-rank_index.ts (gitignored)

declare const Deno: any;

// @ts-ignore
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const FEED_CACHE_TTL_MINUTES = 30;
const MAX_ITEMS_RETURNED = 50;
const MIN_CANDIDATE_FLOOR = 10;
const RECENCY_HALF_LIFE_HOURS = 48;

const TOPIC_KEYWORDS: Record<string, string[]> = {
  ai: ["ai", "artificial intelligence", "machine learning", "ml", "llm"],
  cs: ["computer science", "cs", "algorithms", "programming", "software"],
  math: ["math", "mathematics", "calculus", "linear algebra", "geometry"],
  tech: ["tech", "technology", "engineering", "software"],
  physics: ["physics", "quantum", "mechanics"],
  finance: ["finance", "investing", "economics", "wealth"],
  business: ["business", "startup", "entrepreneurship", "strategy"],
  biology: ["biology", "genetics", "neuroscience", "life"],
  art: ["art", "design", "ux", "ui"],
  literature: ["literature", "writing", "books"],
  history: ["history", "historical"],
  geography: ["geography", "earth", "climate"],
  music: ["music", "audio", "theory"],
  photography: ["photography", "visual arts", "camera"],
  health: ["health", "wellness", "fitness", "medicine"],
};

type ContentRow = {
  id: string;
  source: "youtube" | "news";
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  channel_id: string | null;
  published_at: string | null;
};

// NOTE: this duplicates src/features/feed/scoring.ts on purpose — Metro (the
// React Native bundler) and Deno (Edge Functions) can't share a module
// without a monorepo/workspace setup. If you tune the formula, update BOTH
// this function and the client-side copy.
function matchesWordBoundary(text: string, keyword: string): boolean {
  if (!text || !keyword) return false;
  const escaped = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "iu");
  return regex.test(text);
}

function expandTopicsForMatch(topics: string[]): string[] {
  const expanded = new Set<string>();
  for (const raw of topics) {
    const t = raw.trim().toLowerCase();
    if (!t) continue;
    expanded.add(t);
    const extras = TOPIC_KEYWORDS[t];
    if (extras) {
      for (const kw of extras) expanded.add(kw);
    }
  }
  return Array.from(expanded);
}

function scoreItem(
  item: ContentRow,
  ctx: {
    followedChannelIds: Set<string>;
    channelPriority: Map<string, number>;
    interestTopics: string[];
    likedChannelIds: Set<string>;
  }
): number {
  let score = 0;

  // 1. Recency decay with Math.max(0, ageHours) clamp against future dates
  if (item.published_at) {
    const rawAgeHours =
      (Date.now() - new Date(item.published_at).getTime()) / (1000 * 60 * 60);
    const ageHours = Math.max(0, rawAgeHours);
    score += Math.pow(0.5, ageHours / RECENCY_HALF_LIFE_HOURS) * 40;
  }

  // 2. Followed channel match (30F)
  if (item.channel_id && ctx.followedChannelIds.has(item.channel_id)) {
    score += 30;
    // 3. Priority boost (4P)
    score += (ctx.channelPriority.get(item.channel_id) ?? 1) * 4;
  }

  // 4. Interest keyword match (8M) using distinct whole-word boundary matching
  const haystack = `${item.title} ${item.description ?? ""}`;
  const distinctMatches = new Set<string>();
  for (const topic of ctx.interestTopics) {
    if (topic && matchesWordBoundary(haystack, topic)) {
      distinctMatches.add(topic.toLowerCase().trim());
    }
  }
  score += distinctMatches.size * 8;

  // 5. Past engagement boost (6E)
  if (item.channel_id && ctx.likedChannelIds.has(item.channel_id)) {
    score += 6;
  }

  return Math.round(score * 100) / 100;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  let cachedFallback: { payload: any; generated_at: string } | null = null;

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const body = await req.json().catch(() => ({}));
    const forceRefresh = Boolean(body?.forceRefresh);
    const rawOffset = Number(body?.offset);
    const rawLimit = Number(body?.limit);
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(Math.floor(rawLimit), MAX_ITEMS_RETURNED)
        : MAX_ITEMS_RETURNED;

    const slicePayload = (base: any, isStale = false) => {
      const allItems = Array.isArray(base?.items) ? base.items : [];
      const pageItems = allItems.slice(offset, offset + limit);
      const nextOffset = offset + pageItems.length;
      const hasMore = nextOffset < allItems.length;
      return {
        items: pageItems,
        generated_at: base?.generated_at ?? new Date().toISOString(),
        total: allItems.length,
        offset,
        limit,
        hasMore,
        nextOffset: hasMore ? nextOffset : null,
        ...(isStale ? { stale: true } : {}),
      };
    };

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Read existing cache once (serves fresh hits AND fallback on error)
    const { data: cached } = await userClient
      .from("feed_cache")
      .select("payload, generated_at")
      .eq("user_id", user.id)
      .maybeSingle();

    if (cached?.payload) {
      cachedFallback = cached;
      if (!forceRefresh) {
        const ageMinutes =
          (Date.now() - new Date(cached.generated_at).getTime()) / 60000;
        if (ageMinutes < FEED_CACHE_TTL_MINUTES) {
          return new Response(JSON.stringify(slicePayload(cached.payload)), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // 2. Load this user's follows, interests, and engagement actions (RLS-scoped)
    const [{ data: follows, error: fErr }, { data: interests, error: iErr }, { data: userActions, error: aErr }] =
      await Promise.all([
        userClient
          .from("followed_channels")
          .select("channel_id, priority")
          .eq("user_id", user.id),
        userClient.from("interests").select("topic").eq("user_id", user.id),
        userClient
          .from("user_actions")
          .select("content_id, action")
          .eq("user_id", user.id),
      ]);

    if (fErr || iErr || aErr) {
      throw fErr || iErr || aErr;
    }

    const channelIds = (follows ?? []).map((f: any) => f.channel_id as string);
    const topics = (interests ?? []).map((i: any) =>
      String(i.topic ?? "").trim().toLowerCase()
    ).filter(Boolean);
    const filterTerms = expandTopicsForMatch(topics);

    // 3. Pull candidate pool strictly from DB (`content_items` — NO external API calls)
    const candidateMap = new Map<string, any>();

    if (channelIds.length > 0 || filterTerms.length > 0) {
      const candidateQueries: Promise<any>[] = [];

      if (channelIds.length > 0) {
        candidateQueries.push(
          serviceClient
            .from("content_items")
            .select("*")
            .in("channel_id", channelIds)
            .order("published_at", { ascending: false })
            .limit(300)
        );
      }

      if (filterTerms.length > 0) {
        // Use existing GIN index on content_items.search_vector (~0.8ms vs ~104ms Seq Scan ILIKE)
        const tsQueryParts = filterTerms
          .slice(0, 30)
          .map((term) => {
            const words = term
              .toLowerCase()
              .replace(/[^\p{L}\p{N}\s]+/gu, " ")
              .trim()
              .split(/\s+/)
              .filter(Boolean);
            return words.length > 0 ? `(${words.join(" & ")})` : "";
          })
          .filter(Boolean);

        if (tsQueryParts.length > 0) {
          const tsQuery = tsQueryParts.join(" | ");
          candidateQueries.push(
            serviceClient
              .from("content_items")
              .select("*")
              .textSearch("search_vector", tsQuery, { config: "english" })
              .order("published_at", { ascending: false })
              .limit(300)
          );
        }
      }

      const queryResults = await Promise.all(candidateQueries);
      for (const res of queryResults) {
        if (res.error) throw res.error;
        if (res.data) {
          for (const item of res.data) {
            candidateMap.set(item.id, item);
          }
        }
      }

      // Fallback to ILIKE only if GIN search returned too few matches (e.g. symbol terms like "C++")
      if (filterTerms.length > 0 && candidateMap.size < MIN_CANDIDATE_FLOOR) {
        const orFilter = filterTerms
          .slice(0, 20)
          .flatMap((term) => {
            const clean = term.replace(/[%_,]/g, " ").trim();
            if (!clean) return [];
            return [`title.ilike.%${clean}%`, `description.ilike.%${clean}%`];
          })
          .join(",");
        if (orFilter) {
          const fallbackRes = await serviceClient
            .from("content_items")
            .select("*")
            .or(orFilter)
            .order("published_at", { ascending: false })
            .limit(100);
          if (!fallbackRes.error && fallbackRes.data) {
            for (const item of fallbackRes.data) {
              candidateMap.set(item.id, item);
            }
          }
        }
      }
    }

    // 4. Cold-start / brand-new topic fallback: ensure new users or new topics still see content
    if (candidateMap.size < MIN_CANDIDATE_FLOOR) {
      const { data: recentRows, error: recentErr } = await serviceClient
        .from("content_items")
        .select("*")
        .order("published_at", { ascending: false })
        .limit(MAX_ITEMS_RETURNED);
      if (recentErr) throw recentErr;
      for (const item of recentRows ?? []) {
        candidateMap.set(item.id, item);
      }
    }

    const candidates = Array.from(candidateMap.values());

    const likedIds = new Set<string>(
      (userActions ?? [])
        .filter((a: any) => a.action === "like")
        .map((a: any) => a.content_id as string)
    );
    const savedIds = new Set<string>(
      (userActions ?? [])
        .filter((a: any) => a.action === "save")
        .map((a: any) => a.content_id as string)
    );

    const likedChannelIds = new Set<string>();
    if (likedIds.size > 0) {
      for (const c of candidates) {
        if (likedIds.has(c.id) && c.channel_id) {
          likedChannelIds.add(c.channel_id as string);
        }
      }
      // Also look up liked items outside the current candidate window
      const missingLiked = Array.from(likedIds).filter((id) => !candidateMap.has(id));
      if (missingLiked.length > 0) {
        const { data: likedMeta } = await serviceClient
          .from("content_items")
          .select("channel_id")
          .in("id", missingLiked.slice(0, 100));
        for (const row of likedMeta ?? []) {
          if (row.channel_id) likedChannelIds.add(row.channel_id as string);
        }
      }
    }

    const scoringContext = {
      followedChannelIds: new Set<string>(channelIds),
      channelPriority: new Map<string, number>(
        (follows ?? []).map(
          (f: any) =>
            [f.channel_id as string, (f.priority ?? 1) as number] as [string, number]
        )
      ),
      interestTopics: topics,
      likedChannelIds,
    };

    const ranked = candidates
      .map((item: any) => ({
        ...item,
        score: scoreItem(item as ContentRow, scoringContext),
        liked: likedIds.has(item.id),
        saved: savedIds.has(item.id),
      }))
      .sort((a: any, b: any) => {
        if (b.score !== a.score) return b.score - a.score;
        const timeA = a.published_at ? new Date(a.published_at).getTime() : 0;
        const timeB = b.published_at ? new Date(b.published_at).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return String(a.id).localeCompare(String(b.id));
      })
      .slice(0, MAX_ITEMS_RETURNED);

    const payload = { items: ranked, generated_at: new Date().toISOString() };

    // 5. Write full ranked list to per-user cache (service role), return requested slice
    await serviceClient
      .from("feed_cache")
      .upsert({ user_id: user.id, payload, generated_at: payload.generated_at });

    const pageItems = ranked.slice(offset, offset + limit);
    const nextOffset = offset + pageItems.length;
    const hasMore = nextOffset < ranked.length;

    return new Response(
      JSON.stringify({
        items: pageItems,
        generated_at: payload.generated_at,
        total: ranked.length,
        offset,
        limit,
        hasMore,
        nextOffset: hasMore ? nextOffset : null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    // 6. Stale-cache fallback: never fail the feed if an older cached payload exists
    if (cachedFallback?.payload) {
      return new Response(
        JSON.stringify({
          ...cachedFallback.payload,
          stale: true,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
