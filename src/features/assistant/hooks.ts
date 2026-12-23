import { useState, useEffect, useCallback, useRef } from "react";
import { fetchChatHistory, sendTutorMessage } from "./api";
import type { TutorMessage } from "./types";

export function useTutorChat() {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const lastFailedRef = useRef<{ text: string; tempId: string } | null>(null);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchChatHistory();
      setMessages(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load chat history"
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const send = useCallback(
    async (text: string, options?: { replaceTempId?: string }) => {
      const trimmed = text.trim();
      if (!trimmed || isSending) return false;

      setError(null);
      setIsSending(true);

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const optimisticMsg: TutorMessage = {
        id: tempId,
        role: "user",
        content: trimmed,
        created_at: new Date().toISOString(),
      };

      // Avoid duplicating the user message when retrying a failed turn
      setMessages((prev) => {
        const base = options?.replaceTempId
          ? prev.filter((m) => m.id !== options.replaceTempId)
          : prev;
        return [...base, optimisticMsg];
      });

      try {
        const res = await sendTutorMessage(trimmed);

        if (res.success && res.reply) {
          lastFailedRef.current = null;
          const assistantMsg: TutorMessage = {
            id: `assistant-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            role: "assistant",
            content: res.reply,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [...prev, assistantMsg]);
          return true;
        }

        lastFailedRef.current = { text: trimmed, tempId };
        setError(res.reason || "Unable to get a response from AI Tutor");
        return false;
      } catch (err) {
        lastFailedRef.current = { text: trimmed, tempId };
        setError(
          err instanceof Error ? err.message : "Network error contacting AI Tutor"
        );
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [isSending]
  );

  const retry = useCallback(() => {
    if (lastFailedRef.current && !isSending) {
      const { text, tempId } = lastFailedRef.current;
      send(text, { replaceTempId: tempId });
    }
  }, [send, isSending]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    messages,
    isLoading,
    isSending,
    error,
    canRetry: !!lastFailedRef.current,
    send,
    retry,
    clearError,
    refresh: loadHistory,
  };
}
