import { invokeEdgeFunction } from "../../lib/functions";
import type { SearchResult } from "./types";

export async function searchContent(query: string): Promise<SearchResult[]> {
  const data = await invokeEdgeFunction<{ results?: SearchResult[] }>(
    "search-content",
    { query: query.trim() }
  );
  return Array.isArray(data?.results) ? data.results : [];
}
