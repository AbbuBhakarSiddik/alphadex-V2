import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

type UnifiedResult = {
    id: string;
    type: "youtube" | "news" | "paper";
    title: string;
    description: string | null;
    thumbnailUrl: string | null;
    url: string;
    publishedAt: string | null;
};

function extractTag(xml: string, tag: string): string | null {
    const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
    return match ? match[1].trim() : null;
}

async function searchArxiv(query: string): Promise<UnifiedResult[]> {
    try {
        const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(
            query
        )}&start=0&max_results=8&sortBy=relevance`;
        const res = await fetch(url);
        if (!res.ok) return [];
        const xml = await res.text();

        const entries = xml.split("<entry>").slice(1);
        return entries.map((entryXml) => {
            const id = extractTag(entryXml, "id") ?? crypto.randomUUID();
            const title = (extractTag(entryXml, "title") ?? "Untitled paper").replace(/\s+/g, " ");
            const summary = (extractTag(entryXml, "summary") ?? "").replace(/\s+/g, " ").slice(0, 300);
            const published = extractTag(entryXml, "published");

            return {
                id,
                type: "paper" as const,
                title,
                description: summary,
                thumbnailUrl: null,
                url: id, // arXiv's <id> tag IS the abstract page URL
                publishedAt: published,
            };
        });
    } catch (_err) {
        return [];
    }
}

async function searchContentItems(
    client: ReturnType<typeof createClient>,
    query: string
): Promise<UnifiedResult[]> {
    const trimmed = query.trim();
    const { data, error } = await client
        .from("content_items")
        .select("id, source, external_id, title, description, thumbnail_url, published_at")
        .textSearch("search_vector", trimmed, { type: "plain", config: "english" })
        .limit(20);

    let rows = !error && Array.isArray(data) ? data : [];

    // Fallback to ilike when search_vector column is missing or yields no exact stem matches
    if (error || rows.length === 0) {
        const cleanTerm = trimmed.replace(/[%_,]/g, " ").trim();
        if (cleanTerm) {
            const fallback = await client
                .from("content_items")
                .select("id, source, external_id, title, description, thumbnail_url, published_at")
                .or(`title.ilike.%${cleanTerm}%,description.ilike.%${cleanTerm}%`)
                .order("published_at", { ascending: false })
                .limit(20);
            if (!fallback.error && Array.isArray(fallback.data)) {
                rows = fallback.data;
            }
        }
    }

    return rows.map((row: any) => ({
        id: row.id,
        type: row.source as "youtube" | "news",
        title: row.title,
        description: row.description,
        thumbnailUrl: row.thumbnail_url,
        url:
            row.source === "youtube"
                ? `https://www.youtube.com/watch?v=${row.external_id}`
                : row.external_id,
        publishedAt: row.published_at,
    }));
}

serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }

    try {
        const authHeader = req.headers.get("Authorization");
        if (!authHeader) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const supabaseUrl = Deno.env.get("SUPABASE_URL");
        const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
        if (!supabaseUrl || !supabaseAnonKey) {
            return new Response(JSON.stringify({ error: "Server misconfiguration" }), {
                status: 500,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        const {
            data: { user },
            error: userError,
        } = await userClient.auth.getUser();

        if (userError || !user) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const { query } = await req.json();
        if (!query || typeof query !== "string" || !query.trim()) {
            return new Response(JSON.stringify({ error: "Query is required" }), {
                status: 400,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
        }

        const [contentResults, paperResults] = await Promise.all([
            searchContentItems(userClient, query),
            searchArxiv(query),
        ]);

        // Interleave rather than concatenate, so papers aren't buried at the bottom
        const results: UnifiedResult[] = [];
        const maxLen = Math.max(contentResults.length, paperResults.length);
        for (let i = 0; i < maxLen; i++) {
            if (contentResults[i]) results.push(contentResults[i]);
            if (paperResults[i]) results.push(paperResults[i]);
        }

        return new Response(JSON.stringify({ results }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    } catch (err) {
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }
});
