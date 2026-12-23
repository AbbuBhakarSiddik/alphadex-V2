import { supabase } from "../../lib/supabase";
import { invokeEdgeFunction } from "../../lib/functions";
import type { FollowedChannel, ChannelSearchResult } from "./types";

export type { FollowedChannel, ChannelSearchResult };

/**
 * Fetches the topics/interests associated with the currently authenticated user.
 */
export async function getUserInterests(): Promise<string[]> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;

  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("interests")
    .select("topic")
    .eq("user_id", userId);

  if (error) throw error;
  return (data ?? []).map((row) => row.topic);
}

/**
 * Safely updates the user's interests by inserting/upserting new topics BEFORE
 * deleting removed ones, so a transient error never wipes existing interests.
 */
export async function setUserInterests(topics: string[]): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;

  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const uniqueTopics = Array.from(
    new Set(topics.map((t) => t.trim()).filter(Boolean))
  );

  const { data: existingRows, error: fetchError } = await supabase
    .from("interests")
    .select("topic")
    .eq("user_id", userId);

  if (fetchError) throw fetchError;

  const existingTopics = (existingRows ?? []).map((r) => r.topic as string);
  const existingSet = new Set(existingTopics);
  const targetSet = new Set(uniqueTopics);

  const toAdd = uniqueTopics.filter((t) => !existingSet.has(t));
  const toRemove = existingTopics.filter((t) => !targetSet.has(t));

  if (toAdd.length > 0) {
    const { error: insertError } = await supabase.from("interests").upsert(
      toAdd.map((topic) => ({ user_id: userId, topic })),
      { onConflict: "user_id,topic" }
    );
    if (insertError) throw insertError;
  }

  if (toRemove.length > 0) {
    const { error: deleteError } = await supabase
      .from("interests")
      .delete()
      .eq("user_id", userId)
      .in("topic", toRemove);
    if (deleteError) throw deleteError;
  }
}

/**
 * Returns all channels the current user follows.
 */
export async function getFollowedChannels(): Promise<FollowedChannel[]> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;

  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("followed_channels")
    .select("channel_id, channel_name, priority")
    .eq("user_id", userId);

  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    channel_id: row.channel_id,
    name: row.channel_name ?? row.name ?? "",
    priority: row.priority ?? 1,
  }));
}

/**
 * Follows a YouTube channel for the current user.
 */
export async function followChannel(
  channelId: string,
  name: string
): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;

  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await supabase
    .from("followed_channels")
    .upsert(
      { user_id: userId, channel_id: channelId, channel_name: name, priority: 1 },
      { onConflict: "user_id,channel_id" }
    );

  if (error) throw error;
}

/**
 * Unfollows a YouTube channel for the current user.
 */
export async function unfollowChannel(channelId: string): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;

  const userId = userData.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await supabase
    .from("followed_channels")
    .delete()
    .match({ user_id: userId, channel_id: channelId });

  if (error) throw error;
}

/**
 * Searches YouTube channels by fuzzy query string via the search-channels Edge Function.
 */
export async function searchChannels(
  query: string
): Promise<ChannelSearchResult[]> {
  const data = await invokeEdgeFunction<{ results?: ChannelSearchResult[] }>(
    "search-channels",
    { query: query.trim() }
  );
  return Array.isArray(data?.results) ? data.results : [];
}
