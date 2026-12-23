import { supabase } from "../../lib/supabase";
import { invokeEdgeFunction } from "../../lib/functions";
import type { ChatMessage, SendMessageResponse } from "./types";

export const MAX_CHAT_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB server limit
export const CHAT_PAGE_SIZE = 30;

export type PublicProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
};

export type ChatCursor = {
  createdAt: string;
  id: string;
};

export type ChatPageResult = {
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: ChatCursor | null;
};

/**
 * Resolves the active global chat room dynamically from `chat_rooms`
 * so the app works across live (69b957f2-...) and fresh DB seeds without
 * relying on a hardcoded room UUID.
 */
export async function fetchGlobalRoomId(): Promise<string> {
  const { data: globalRoom, error: globalError } = await supabase
    .from("chat_rooms")
    .select("id")
    .eq("is_global", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!globalError && globalRoom?.id) {
    return globalRoom.id as string;
  }

  const { data: anyRoom, error: anyError } = await supabase
    .from("chat_rooms")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (anyError) throw anyError;
  if (!anyRoom?.id) {
    throw new Error("No global chat room is configured.");
  }
  return anyRoom.id as string;
}

/**
 * Looks up safe public display fields (`id`, `full_name`, `avatar_url`) from
 * the `public_profiles` view (falls back to RLS-scoped `profiles` if needed).
 */
export async function fetchPublicProfiles(
  userIds: string[]
): Promise<Map<string, PublicProfile>> {
  const map = new Map<string, PublicProfile>();
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from("public_profiles")
    .select("id, full_name, avatar_url")
    .in("id", uniqueIds);

  if (!error && data) {
    for (const row of data as PublicProfile[]) {
      map.set(row.id, row);
    }
    return map;
  }

  const { data: fallback } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url")
    .in("id", uniqueIds);

  if (fallback) {
    for (const row of fallback as PublicProfile[]) {
      map.set(row.id, row);
    }
  }
  return map;
}

/**
 * Keyset-paginated fetch for visible chat messages (newest first).
 * Uses `(created_at, id)` cursor so live realtime inserts never cause skipped
 * or duplicated rows between pages.
 */
export async function fetchMessagesPage(
  roomId: string,
  options?: { limit?: number; before?: ChatCursor | null }
): Promise<ChatPageResult> {
  const limit = Math.max(1, Math.min(options?.limit ?? CHAT_PAGE_SIZE, 100));
  const before = options?.before ?? null;

  let query = supabase
    .from("chat_messages")
    .select(
      "id, room_id, sender_id, content, attachment_url, attachment_type, status, created_at"
    )
    .eq("room_id", roomId)
    .eq("status", "visible");

  if (before?.createdAt && before?.id) {
    query = query.or(
      `created_at.lt.${before.createdAt},and(created_at.eq.${before.createdAt},id.lt.${before.id})`
    );
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (error) throw error;

  const rawRows = data || [];
  const hasMore = rawRows.length > limit;
  const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;

  const senderIds = pageRows.map((r: any) => r.sender_id).filter(Boolean);
  const profileMap = await fetchPublicProfiles(senderIds);

  const messages: ChatMessage[] = pageRows.map((row: any) => {
    const profile = profileMap.get(row.sender_id);
    return {
      id: row.id,
      room_id: row.room_id,
      user_id: row.sender_id,
      text: row.content ?? null,
      attachment_url: row.attachment_url,
      attachment_type: row.attachment_type,
      status: row.status,
      created_at: row.created_at,
      sender_name: profile?.full_name ?? "Anonymous",
      sender_avatar_url: profile?.avatar_url ?? null,
    };
  });

  const tail = messages[messages.length - 1];
  const nextCursor: ChatCursor | null =
    hasMore && tail ? { createdAt: tail.created_at, id: tail.id } : null;

  return { messages, hasMore, nextCursor };
}

/**
 * Convenience wrapper returning just the first page of messages.
 */
export async function fetchMessages(
  roomId: string,
  limit = CHAT_PAGE_SIZE
): Promise<ChatMessage[]> {
  const { messages } = await fetchMessagesPage(roomId, { limit });
  return messages;
}

export async function uploadAttachment(
  fileUri: string,
  mimeType: string,
  fileExtension: string
): Promise<string> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    throw new Error("User must be authenticated to upload attachments");
  }

  const response = await fetch(fileUri);
  if (!response.ok) {
    throw new Error("Unable to read selected file");
  }
  const blob = await response.blob();
  if (blob.size > MAX_CHAT_ATTACHMENT_BYTES) {
    throw new Error("Attachments in Community Chat must be 3 MB or smaller.");
  }

  const cleanExt = fileExtension.replace(/^\./, "").toLowerCase() || "bin";
  const uniqueId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  const filePath = `${userData.user.id}/${uniqueId}.${cleanExt}`;

  const arrayBuffer = await new Response(blob).arrayBuffer();

  const { data, error } = await supabase.storage
    .from("chat-pending")
    .upload(filePath, arrayBuffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (error) throw error;
  return data.path;
}

// Longer than send-chat-message worst-case runtime:
// text (20s * 2) + attachment (20s * 2) + storage/DB overhead (~10s) = ~90s
export const CHAT_SEND_TIMEOUT_MS = 95000;

export async function sendMessage(
  roomId: string,
  text?: string,
  attachmentPath?: string,
  attachmentType?: "image" | "pdf"
): Promise<SendMessageResponse> {
  try {
    return await invokeEdgeFunction<SendMessageResponse>(
      "send-chat-message",
      {
        roomId,
        text,
        attachmentPath,
        attachmentType,
      },
      { timeoutMs: CHAT_SEND_TIMEOUT_MS }
    );
  } catch (err) {
    return {
      success: false,
      reason: err instanceof Error ? err.message : "Failed to send message",
    };
  }
}

export async function getSignedAttachmentUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("chat-attachments")
    .createSignedUrl(path, 3600);

  if (error) throw error;
  return data.signedUrl;
}
