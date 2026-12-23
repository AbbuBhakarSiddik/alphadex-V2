import { supabase } from "../../lib/supabase";

export type AdminMetrics = {
  totalUsers: number | null;
  totalContent: number | null;
  totalLikes: number | null;
  totalSaves: number | null;
  totalMessages: number | null;
  totalFiles: number | null;
  topContent: { id: string; title: string; source: string; likes: number }[];
  recentUsers: { id: string; name: string; role: string; createdAt: string }[];
};

async function safeCount(
  table: string,
  filter?: { column: string; value: string }
): Promise<number | null> {
  try {
    let query = supabase
      .from(table)
      .select("id", { count: "exact", head: true });
    if (filter) {
      query = query.eq(filter.column, filter.value);
    }
    const { count, error } = await query;
    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

export async function fetchAdminMetrics(): Promise<AdminMetrics> {
  const [
    totalUsers,
    totalContent,
    totalLikes,
    totalSaves,
    totalMessages,
    totalFiles,
    actionsRes,
    profilesRes,
  ] = await Promise.all([
    safeCount("profiles"),
    safeCount("content_items"),
    safeCount("user_actions", { column: "action", value: "like" }),
    safeCount("user_actions", { column: "action", value: "save" }),
    safeCount("chat_messages"),
    safeCount("user_files"),
    supabase
      .from("user_actions")
      .select("content_id, content_items(title, source)")
      .eq("action", "like")
      .limit(200),
    supabase
      .from("profiles")
      .select("id, full_name, role, created_at")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const likeMap = new Map<
    string,
    { id: string; title: string; source: string; likes: number }
  >();
  if (!actionsRes.error && actionsRes.data) {
    for (const row of actionsRes.data as any[]) {
      const id = row.content_id as string;
      const existing = likeMap.get(id);
      if (existing) {
        existing.likes++;
      } else {
        likeMap.set(id, {
          id,
          title: row.content_items?.title ?? "Untitled item",
          source: row.content_items?.source ?? "youtube",
          likes: 1,
        });
      }
    }
  }

  const topContent = Array.from(likeMap.values())
    .sort((a, b) => b.likes - a.likes)
    .slice(0, 5);

  const recentUsers =
    !profilesRes.error && profilesRes.data
      ? (profilesRes.data as any[]).map((p) => ({
          id: p.id,
          name: p.full_name || "Learner",
          role: p.role || "user",
          createdAt: p.created_at,
        }))
      : [];

  return {
    totalUsers,
    totalContent,
    totalLikes,
    totalSaves,
    totalMessages,
    totalFiles,
    topContent,
    recentUsers,
  };
}
