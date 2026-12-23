import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "../../lib/supabase";
import {
  fetchMessagesPage,
  fetchPublicProfiles,
  uploadAttachment,
  sendMessage,
  CHAT_PAGE_SIZE,
  type ChatCursor,
} from "./api";
import type { ChatMessage, SendMessageResponse } from "./types";

function normalizeMessage(raw: any): ChatMessage {
  return {
    id: raw.id,
    room_id: raw.room_id,
    user_id: raw.user_id || raw.sender_id,
    text: raw.text ?? raw.content ?? null,
    attachment_url: raw.attachment_url,
    attachment_type: raw.attachment_type,
    status: raw.status,
    created_at: raw.created_at,
    sender_name: raw.profiles?.full_name ?? raw.sender_name ?? "Anonymous",
    sender_avatar_url: raw.profiles?.avatar_url ?? raw.sender_avatar_url ?? null,
  };
}

export function useChat(roomId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const cursorRef = useRef<ChatCursor | null>(null);
  const loadingMoreRef = useRef<boolean>(false);

  const loadMessages = useCallback(async () => {
    if (!roomId) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const page = await fetchMessagesPage(roomId, { limit: CHAT_PAGE_SIZE });
      setMessages(page.messages);
      setHasMore(page.hasMore);
      cursorRef.current = page.nextCursor;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat messages");
    } finally {
      setIsLoading(false);
    }
  }, [roomId]);

  const loadMore = useCallback(async () => {
    if (!roomId || !hasMore || loadingMoreRef.current || !cursorRef.current) {
      return;
    }
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    try {
      const page = await fetchMessagesPage(roomId, {
        limit: CHAT_PAGE_SIZE,
        before: cursorRef.current,
      });
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const older = page.messages.filter((m) => !seen.has(m.id));
        return [...prev, ...older];
      });
      setHasMore(page.hasMore);
      cursorRef.current = page.nextCursor;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load older messages"
      );
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  }, [roomId, hasMore]);

  useEffect(() => {
    cursorRef.current = null;
    setHasMore(false);
    loadMessages();
  }, [loadMessages]);

  // Subscribe to real-time INSERT, UPDATE, and DELETE events for this room
  useEffect(() => {
    if (!roomId) return;

    const channel = supabase
      .channel(`room_messages_${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${roomId}`,
        },
        async (payload) => {
          const raw = payload.new as any;
          if (raw.status !== "visible") return;

          const userId = raw.user_id || raw.sender_id;
          let sender_name = raw.sender_name || "Anonymous";
          let sender_avatar_url: string | null = raw.sender_avatar_url || null;

          if (userId && !raw.sender_name) {
            const profiles = await fetchPublicProfiles([userId]);
            const profile = profiles.get(userId);
            if (profile) {
              sender_name = profile.full_name ?? "Anonymous";
              sender_avatar_url = profile.avatar_url ?? null;
            }
          }

          const newMsg = normalizeMessage({
            ...raw,
            sender_name,
            sender_avatar_url,
          });

          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [newMsg, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const raw = payload.new as any;
          if (raw.status !== "visible") {
            setMessages((prev) => prev.filter((m) => m.id !== raw.id));
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === raw.id
                  ? { ...m, text: raw.text ?? raw.content ?? m.text }
                  : m
              )
            );
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const oldRow = payload.old as any;
          if (oldRow?.id) {
            setMessages((prev) => prev.filter((m) => m.id !== oldRow.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  const sendText = useCallback(
    async (text: string): Promise<SendMessageResponse> => {
      const trimmed = text.trim();
      if (!trimmed || !roomId) {
        return { success: false, reason: "Message text cannot be empty" };
      }

      setIsSending(true);
      try {
        const res = await sendMessage(roomId, trimmed);
        if (res.success && res.message) {
          const normalizedMsg = normalizeMessage(res.message);
          setMessages((prev) => {
            if (prev.some((m) => m.id === normalizedMsg.id)) return prev;
            return [normalizedMsg, ...prev];
          });
        }
        return res;
      } catch (err) {
        return {
          success: false,
          reason: err instanceof Error ? err.message : "Failed to send message",
        };
      } finally {
        setIsSending(false);
      }
    },
    [roomId]
  );

  const sendAttachment = useCallback(
    async (
      fileUri: string,
      mimeType: string,
      fileExtension: string,
      attachmentType: "image" | "pdf",
      text?: string
    ): Promise<SendMessageResponse> => {
      if (!fileUri || !roomId) {
        return { success: false, reason: "No file selected" };
      }

      setIsSending(true);
      try {
        const pendingPath = await uploadAttachment(fileUri, mimeType, fileExtension);
        const res = await sendMessage(
          roomId,
          text?.trim() || undefined,
          pendingPath,
          attachmentType
        );

        if (res.success && res.message) {
          const normalizedMsg = normalizeMessage(res.message);
          setMessages((prev) => {
            if (prev.some((m) => m.id === normalizedMsg.id)) return prev;
            return [normalizedMsg, ...prev];
          });
        }
        return res;
      } catch (err) {
        return {
          success: false,
          reason:
            err instanceof Error
              ? err.message
              : "Failed to upload or send attachment",
        };
      } finally {
        setIsSending(false);
      }
    },
    [roomId]
  );

  return {
    messages,
    isLoading,
    isLoadingMore,
    hasMore,
    isSending,
    error,
    refresh: loadMessages,
    loadMore,
    sendText,
    sendAttachment,
  };
}
