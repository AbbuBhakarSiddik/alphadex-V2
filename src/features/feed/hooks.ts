import { useCallback, useEffect } from "react";
import { useFeedStore } from "./store";
import { fetchFeed, setUserAction, FEED_PAGE_SIZE } from "./api";

export function useFeed() {
  const {
    items,
    hiddenIds,
    hasLoaded,
    isLoading,
    isLoadingMore,
    isRefreshing,
    hasMore,
    nextOffset,
    total,
    error,
    needsRefresh,
    setNeedsRefresh,
    setPage,
    appendPage,
    toggleAction,
    hideItem,
    setLoading,
    setLoadingMore,
    setRefreshing,
    setError,
  } = useFeedStore();

  const load = useCallback(
    async (opts?: { forceRefresh?: boolean }) => {
      const setBusy = opts?.forceRefresh ? setRefreshing : setLoading;
      setBusy(true);
      setError(null);
      try {
        const payload = await fetchFeed({
          forceRefresh: opts?.forceRefresh ?? false,
          offset: 0,
          limit: FEED_PAGE_SIZE,
        });
        setPage(payload.items, {
          hasMore: payload.hasMore,
          nextOffset: payload.nextOffset,
          total: payload.total,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load feed");
      } finally {
        setBusy(false);
      }
    },
    [setPage, setLoading, setRefreshing, setError]
  );

  const loadMore = useCallback(async () => {
    if (!hasMore || isLoadingMore || isLoading || isRefreshing || nextOffset === null) {
      return;
    }
    setLoadingMore(true);
    try {
      const payload = await fetchFeed({
        forceRefresh: false,
        offset: nextOffset,
        limit: FEED_PAGE_SIZE,
      });
      appendPage(payload.items, {
        hasMore: payload.hasMore,
        nextOffset: payload.nextOffset,
        total: payload.total,
      });
    } catch {
      // Keep already-loaded items intact on pagination fetch failure
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, isLoadingMore, isLoading, isRefreshing, nextOffset, setLoadingMore, appendPage]);

  useEffect(() => {
    if (!hasLoaded && !isLoading) {
      load();
    }
  }, [hasLoaded, isLoading, load]);

  const like = useCallback(
    async (contentId: string, currentlyLiked: boolean) => {
      toggleAction(contentId, "liked", !currentlyLiked);
      try {
        await setUserAction(contentId, "like", !currentlyLiked);
      } catch {
        toggleAction(contentId, "liked", currentlyLiked);
      }
    },
    [toggleAction]
  );

  const save = useCallback(
    async (contentId: string, currentlySaved: boolean) => {
      toggleAction(contentId, "saved", !currentlySaved);
      try {
        await setUserAction(contentId, "save", !currentlySaved);
      } catch {
        toggleAction(contentId, "saved", currentlySaved);
      }
    },
    [toggleAction]
  );

  const visibleItems = hiddenIds.length
    ? items.filter((item) => !hiddenIds.includes(item.id))
    : items;

  return {
    items: visibleItems,
    allItems: items,
    total,
    hasMore,
    isLoading,
    isLoadingMore,
    isRefreshing,
    error,
    needsRefresh,
    setNeedsRefresh,
    refresh: () => load({ forceRefresh: true }),
    reload: () => load({ forceRefresh: false }),
    loadMore,
    like,
    save,
    hideItem,
  };
}
