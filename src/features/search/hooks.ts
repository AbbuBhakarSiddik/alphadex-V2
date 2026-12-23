import { useCallback, useEffect, useRef, useState } from "react";
import { searchContent } from "./api";
import type { SearchResult } from "./types";

const DEBOUNCE_MS = 450;

export function useSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  const executeSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setResults([]);
      setError(null);
      setIsSearching(false);
      setHasSearched(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    setIsSearching(true);
    setError(null);

    try {
      const r = await searchContent(trimmed);
      if (requestId !== requestIdRef.current) return;
      setResults(r);
      setHasSearched(true);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err instanceof Error ? err.message : "Search failed");
      setHasSearched(true);
    } finally {
      if (requestId === requestIdRef.current) {
        setIsSearching(false);
      }
    }
  }, []);

  const runSearch = useCallback(
    (q: string) => {
      setQuery(q);
      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (!q.trim()) {
        requestIdRef.current++;
        setResults([]);
        setError(null);
        setIsSearching(false);
        setHasSearched(false);
        return;
      }

      debounceRef.current = setTimeout(() => executeSearch(q), DEBOUNCE_MS);
    },
    [executeSearch]
  );

  const submitSearch = useCallback(
    (overrideQuery?: string) => {
      const target = overrideQuery ?? query;
      setQuery(target);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      executeSearch(target);
    },
    [query, executeSearch]
  );

  const clearSearch = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestIdRef.current++;
    setQuery("");
    setResults([]);
    setError(null);
    setIsSearching(false);
    setHasSearched(false);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return {
    query,
    results,
    isSearching,
    error,
    hasSearched,
    runSearch,
    submitSearch,
    clearSearch,
  };
}
