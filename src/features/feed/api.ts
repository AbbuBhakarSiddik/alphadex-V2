import { supabase } from "../../lib/supabase";
import { invokeEdgeFunction } from "../../lib/functions";
import type { FeedCachePayload, UserActionType } from "./types";

export const FEED_PAGE_SIZE = 20;

/**
 * Invokes the DB-only `feed-rank` Edge Function with optional pagination over
 * the user's cached ranked list (`offset`, `limit`).
 */
export async function fetchFeed(options?: {
  forceRefresh?: boolean;
  offset?: number;
  limit?: number;
}): Promise<FeedCachePayload> {
  const offset = Math.max(0, options?.offset ?? 0);
  const limit = Math.max(1, Math.min(options?.limit ?? FEED_PAGE_SIZE, 50));

  const data = await invokeEdgeFunction<FeedCachePayload>("feed-rank", {
    forceRefresh: options?.forceRefresh ?? false,
    offset,
    limit,
  });

  const items = Array.isArray(data?.items) ? data.items : [];
  return {
    items,
    generated_at: data?.generated_at ?? new Date().toISOString(),
    total: typeof data?.total === "number" ? data.total : items.length,
    offset: typeof data?.offset === "number" ? data.offset : offset,
    limit: typeof data?.limit === "number" ? data.limit : limit,
    hasMore: Boolean(data?.hasMore),
    nextOffset: typeof data?.nextOffset === "number" ? data.nextOffset : null,
    stale: Boolean(data?.stale),
  };
}

export async function setUserAction(
  contentId: string,
  action: UserActionType,
  isActive: boolean
) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  if (isActive) {
    const { error } = await supabase
      .from("user_actions")
      .upsert(
        { user_id: userId, content_id: contentId, action },
        { onConflict: "user_id,content_id,action" }
      );
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("user_actions")
      .delete()
      .match({ user_id: userId, content_id: contentId, action });
    if (error) throw error;
  }
}
