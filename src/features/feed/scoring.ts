import type { ContentItem } from "./types";

export type ScoringInput = {
  item: ContentItem;
  followedChannelIds: Set<string>;
  channelPriority: Map<string, number>; // channel_id -> priority (1-5)
  interestTopics: string[]; // lowercase topic keywords
  likedChannelIds: Set<string>; // channels the user has liked content from before
};

const RECENCY_HALF_LIFE_HOURS = 48;

/**
 * Escapes special regex characters and checks for whole-word boundary match.
 * Uses Unicode-aware lookarounds (?<![\p{L}\p{N}_])...(?![\p{L}\p{N}_]) with 'u' flag.
 * Prevents substring false positives (e.g. topic 'ai' matching 'chair' or 'art' matching 'particle')
 * while correctly matching symbols like 'C++', 'C#', '.NET' and non-ASCII scripts.
 */
export function matchesWordBoundary(text: string, keyword: string): boolean {
  if (!text || !keyword) return false;
  const escaped = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "iu");
  return regex.test(text);
}

/**
 * Filters the candidate pool ensuring items either come from followed channels
 * or match at least one interest topic via whole-word boundaries.
 */
export function filterCandidatePool(
  items: ContentItem[],
  topics: string[],
  followedChannelIds: Set<string>
): ContentItem[] {
  if (topics.length === 0 && followedChannelIds.size === 0) return items;

  return items.filter((item) => {
    if (item.channel_id && followedChannelIds.has(item.channel_id)) {
      return true;
    }
    const haystack = `${item.title} ${item.description ?? ""}`;
    return topics.some((topic) => matchesWordBoundary(haystack, topic));
  });
}

/**
 * Scores a single content item for a specific user. Higher = show sooner.
 * Formula: S = 40 * 0.5^(max(0, dt)/48) + 30F + 4P + 8M + 6E
 */
export function scoreContentItem({
  item,
  followedChannelIds,
  channelPriority,
  interestTopics,
  likedChannelIds,
}: ScoringInput): number {
  let score = 0;

  // 1. Recency decay with Math.max(0, ageHours) clamp against future dates
  if (item.published_at) {
    const rawAgeHours =
      (Date.now() - new Date(item.published_at).getTime()) / (1000 * 60 * 60);
    const ageHours = Math.max(0, rawAgeHours);
    const recencyScore = Math.pow(0.5, ageHours / RECENCY_HALF_LIFE_HOURS);
    score += recencyScore * 40; // up to 40 points
  }

  // 2. Followed channel match (30F)
  if (item.channel_id && followedChannelIds.has(item.channel_id)) {
    score += 30;

    // 3. Channel priority (4P, priority 1-5, default 1)
    const priority = channelPriority.get(item.channel_id) ?? 1;
    score += priority * 4; // up to +20 for priority 5
  }

  // 4. Interest keyword match (8M) using distinct whole-word boundary matching
  const haystack = `${item.title} ${item.description ?? ""}`;
  const distinctMatches = new Set<string>();

  for (const topic of interestTopics) {
    if (topic && matchesWordBoundary(haystack, topic)) {
      distinctMatches.add(topic.toLowerCase().trim());
    }
  }
  score += distinctMatches.size * 8;

  // 5. Past engagement with this channel (6E)
  if (item.channel_id && likedChannelIds.has(item.channel_id)) {
    score += 6;
  }

  return Math.round(score * 100) / 100;
}

/**
 * Scores and deterministically sorts a full list of items:
 * Primary: Score DESC
 * Secondary: Published date DESC (newer items first on score ties)
 * Tertiary: Item ID ASC (deterministic lexicographical tie-break)
 */
export function rankFeed(
  items: ContentItem[],
  context: Omit<ScoringInput, "item">
): { item: ContentItem; score: number }[] {
  return items
    .map((item) => ({ item, score: scoreContentItem({ item, ...context }) }))
    .sort((a, b) => {
      // Primary: score descending
      if (b.score !== a.score) {
        return b.score - a.score;
      }

      // Secondary: published_at descending (newer first)
      const timeA = a.item.published_at ? new Date(a.item.published_at).getTime() : 0;
      const timeB = b.item.published_at ? new Date(b.item.published_at).getTime() : 0;
      if (timeB !== timeA) {
        return timeB - timeA;
      }

      // Tertiary: deterministic tie-break on ID ascending
      return a.item.id.localeCompare(b.item.id);
    });
}
