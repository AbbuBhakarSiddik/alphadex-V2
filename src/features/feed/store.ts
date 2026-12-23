import { create } from "zustand";
import type { ScoredContentItem } from "./types";

type FeedState = {
  items: ScoredContentItem[];
  hiddenIds: string[];
  hasLoaded: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  hasMore: boolean;
  nextOffset: number | null;
  total: number;
  error: string | null;
  needsRefresh: boolean;
  pendingTutorPrompt: string | null;
  setPage: (
    items: ScoredContentItem[],
    meta?: { hasMore?: boolean; nextOffset?: number | null; total?: number }
  ) => void;
  appendPage: (
    items: ScoredContentItem[],
    meta?: { hasMore?: boolean; nextOffset?: number | null; total?: number }
  ) => void;
  setItems: (items: ScoredContentItem[]) => void;
  toggleAction: (
    contentId: string,
    action: "liked" | "saved",
    value: boolean
  ) => void;
  hideItem: (contentId: string) => void;
  setHasLoaded: (v: boolean) => void;
  setLoading: (v: boolean) => void;
  setLoadingMore: (v: boolean) => void;
  setRefreshing: (v: boolean) => void;
  setError: (v: string | null) => void;
  setNeedsRefresh: (v: boolean) => void;
  setPendingTutorPrompt: (prompt: string | null) => void;
  reset: () => void;
};

export const useFeedStore = create<FeedState>((set) => ({
  items: [],
  hiddenIds: [],
  hasLoaded: false,
  isLoading: false,
  isLoadingMore: false,
  isRefreshing: false,
  hasMore: false,
  nextOffset: null,
  total: 0,
  error: null,
  needsRefresh: false,
  pendingTutorPrompt: null,
  setPage: (items, meta) =>
    set({
      items,
      hasLoaded: true,
      hasMore: meta?.hasMore ?? false,
      nextOffset: meta?.nextOffset ?? null,
      total: meta?.total ?? items.length,
    }),
  appendPage: (moreItems, meta) =>
    set((state) => {
      const seen = new Set(state.items.map((i) => i.id));
      const deduped = moreItems.filter((i) => !seen.has(i.id));
      const combined = [...state.items, ...deduped];
      return {
        items: combined,
        hasMore: meta?.hasMore ?? false,
        nextOffset: meta?.nextOffset ?? null,
        total: meta?.total ?? combined.length,
      };
    }),
  setItems: (items) =>
    set({ items, hasLoaded: true, hasMore: false, nextOffset: null, total: items.length }),
  toggleAction: (contentId, action, value) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.id === contentId ? { ...item, [action]: value } : item
      ),
    })),
  hideItem: (contentId) =>
    set((state) => ({
      hiddenIds: state.hiddenIds.includes(contentId)
        ? state.hiddenIds
        : [...state.hiddenIds, contentId],
    })),
  setHasLoaded: (hasLoaded) => set({ hasLoaded }),
  setLoading: (isLoading) => set({ isLoading }),
  setLoadingMore: (isLoadingMore) => set({ isLoadingMore }),
  setRefreshing: (isRefreshing) => set({ isRefreshing }),
  setError: (error) => set({ error }),
  setNeedsRefresh: (needsRefresh) => set({ needsRefresh }),
  setPendingTutorPrompt: (pendingTutorPrompt) => set({ pendingTutorPrompt }),
  reset: () =>
    set({
      items: [],
      hiddenIds: [],
      hasLoaded: false,
      isLoading: false,
      isLoadingMore: false,
      isRefreshing: false,
      hasMore: false,
      nextOffset: null,
      total: 0,
      error: null,
      needsRefresh: false,
      pendingTutorPrompt: null,
    }),
}));
