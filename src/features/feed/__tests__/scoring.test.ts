import { scoreContentItem, rankFeed, matchesWordBoundary, filterCandidatePool } from "../scoring";
import type { ContentItem } from "../types";

function makeItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: "1",
    source: "youtube",
    external_id: "yt-1",
    title: "Intro to Machine Learning",
    description: "A beginner friendly walkthrough of ML basics",
    thumbnail_url: null,
    channel_id: "chan-1",
    published_at: new Date().toISOString(),
    metadata: {},
    ...overrides,
  };
}

const baseContext = {
  followedChannelIds: new Set<string>(),
  channelPriority: new Map<string, number>(),
  interestTopics: [] as string[],
  likedChannelIds: new Set<string>(),
};

describe("scoreContentItem", () => {
  it("gives a recent item a higher recency contribution than an old one", () => {
    const recent = makeItem({ published_at: new Date().toISOString() });
    const old = makeItem({
      published_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 30).toISOString(),
    });

    const recentScore = scoreContentItem({ item: recent, ...baseContext });
    const oldScore = scoreContentItem({ item: old, ...baseContext });

    expect(recentScore).toBeGreaterThan(oldScore);
  });

  it("clamps future dates to ageHours = 0 (prevents exponential score explosion)", () => {
    // 2 days in the future
    const futureItem = makeItem({
      published_at: new Date(Date.now() + 1000 * 60 * 60 * 48).toISOString(),
    });
    const nowItem = makeItem({ published_at: new Date().toISOString() });

    const futureScore = scoreContentItem({ item: futureItem, ...baseContext });
    const nowScore = scoreContentItem({ item: nowItem, ...baseContext });

    // Both should receive the maximum capped recency score of 40 points
    expect(futureScore).toBe(40);
    expect(nowScore).toBe(40);
  });

  it("boosts items from followed channels", () => {
    const item = makeItem({ channel_id: "chan-1" });

    const notFollowed = scoreContentItem({ item, ...baseContext });
    const followed = scoreContentItem({
      item,
      ...baseContext,
      followedChannelIds: new Set(["chan-1"]),
    });

    expect(followed).toBeGreaterThan(notFollowed);
  });

  it("scales the followed-channel boost with priority", () => {
    const item = makeItem({ channel_id: "chan-1" });
    const context = {
      ...baseContext,
      followedChannelIds: new Set(["chan-1"]),
    };

    const lowPriority = scoreContentItem({
      item,
      ...context,
      channelPriority: new Map([["chan-1", 1]]),
    });
    const highPriority = scoreContentItem({
      item,
      ...context,
      channelPriority: new Map([["chan-1", 5]]),
    });

    expect(highPriority).toBeGreaterThan(lowPriority);
  });

  it("boosts items matching interest topics", () => {
    const item = makeItem({ title: "Deep dive into neural networks" });

    const noMatch = scoreContentItem({ item, ...baseContext });
    const match = scoreContentItem({
      item,
      ...baseContext,
      interestTopics: ["neural networks"],
    });

    expect(match).toBeGreaterThan(noMatch);
  });

  it("enforces whole word boundary matching (no false substring matches)", () => {
    // Topic 'ai' must not match 'chair' or 'training'
    const chairItem = makeItem({ title: "Comfortable ergonomic chair review", description: "Desk setup" });
    const aiItem = makeItem({ title: "Modern AI architectures", description: "Transformers" });

    const chairScore = scoreContentItem({
      item: chairItem,
      ...baseContext,
      interestTopics: ["ai"],
    });
    const aiScore = scoreContentItem({
      item: aiItem,
      ...baseContext,
      interestTopics: ["ai"],
    });

    // Chair has 0 topic boost (+0), AI item has topic boost (+8)
    expect(aiScore - chairScore).toBe(8);

    // Topic 'art' must not match 'particle'
    const particleItem = makeItem({ title: "Subatomic particle physics lecture", description: "CERN" });
    const artItem = makeItem({ title: "Modern art history and exhibition", description: "Gallery" });

    const particleScore = scoreContentItem({
      item: particleItem,
      ...baseContext,
      interestTopics: ["art"],
    });
    const artScore = scoreContentItem({
      item: artItem,
      ...baseContext,
      interestTopics: ["art"],
    });

    expect(particleScore).toBe(40); // 0 topic boost
    expect(artScore).toBe(48); // +8 topic boost
  });

  it("correctly matches programming symbols with punctuation ('C++', 'C#', '.NET')", () => {
    // C++
    expect(matchesWordBoundary("Learn C++ for game development", "C++")).toBe(true);
    expect(matchesWordBoundary("Learn C++20 for systems programming", "C++")).toBe(false); // followed by number

    // C#
    expect(matchesWordBoundary("Building apps in C# and .NET", "C#")).toBe(true);
    expect(matchesWordBoundary("C# programming guide", "C#")).toBe(true);

    // .NET
    expect(matchesWordBoundary("Modern .NET 8 microservices", ".NET")).toBe(true);
    expect(matchesWordBoundary("ASP.NET Core Web APIs", ".NET")).toBe(false); // preceded by letters 'ASP'
  });

  it("correctly matches non-ASCII topics with Unicode letters", () => {
    expect(matchesWordBoundary("Willkommen in München heute!", "München")).toBe(true);
    expect(matchesWordBoundary("Un bon café le matin", "café")).toBe(true);
    expect(matchesWordBoundary("これは 日本語 のチュートリアルです", "日本語")).toBe(true);
    expect(matchesWordBoundary("Уроки русского языка онлайн", "русский")).toBe(false); // suffix different
    expect(matchesWordBoundary("Курс русский язык для начинающих", "русский")).toBe(true);
  });

  it("counts distinct matched topics only once", () => {
    // Item mentions 'python' 5 times in title and description
    const item = makeItem({
      title: "Python for beginners: Python tips, Python code",
      description: "Learn Python and Python libraries",
    });

    const score = scoreContentItem({
      item,
      ...baseContext,
      interestTopics: ["python"],
    });

    // Recency (40) + single distinct topic match (8) = 48
    expect(score).toBe(48);
  });

  it("gives a small boost for channels the user has liked before, even if unfollowed", () => {
    const item = makeItem({ channel_id: "chan-2" });

    const noHistory = scoreContentItem({ item, ...baseContext });
    const withHistory = scoreContentItem({
      item,
      ...baseContext,
      likedChannelIds: new Set(["chan-2"]),
    });

    expect(withHistory).toBeGreaterThan(noHistory);
  });
});

describe("rankFeed", () => {
  it("sorts items by score descending", () => {
    const itemA = makeItem({ id: "a", title: "General talk" });
    const itemB = makeItem({ id: "b", title: "Machine learning masterclass" });

    const ranked = rankFeed([itemA, itemB], {
      ...baseContext,
      interestTopics: ["machine learning"],
    });

    expect(ranked[0].item.id).toBe("b");
    expect(ranked[1].item.id).toBe("a");
  });

  it("breaks score ties by published date descending (newer first)", () => {
    // Both items are 10+ years old so recency decay scores round to 0.00, causing an exact score tie (0 == 0)
    const tenYearsAgo = new Date(Date.now() - 1000 * 60 * 60 * 24 * 365 * 10).toISOString();
    const nineYearsAgo = new Date(Date.now() - 1000 * 60 * 60 * 24 * 365 * 9).toISOString();

    const itemOlder = makeItem({ id: "older-item", published_at: tenYearsAgo, title: "Same" });
    const itemNewer = makeItem({ id: "newer-item", published_at: nineYearsAgo, title: "Same" });

    const ranked = rankFeed([itemOlder, itemNewer], baseContext);
    expect(ranked[0].item.id).toBe("newer-item");
    expect(ranked[1].item.id).toBe("older-item");
  });

  it("handles edge cases in matchesWordBoundary and filterCandidatePool", () => {
    expect(matchesWordBoundary("", "test")).toBe(false);
    expect(matchesWordBoundary("hello", "")).toBe(false);

    // Empty filter candidates
    const item = makeItem();
    expect(filterCandidatePool([item], [], new Set())).toEqual([item]);
  });

  it("breaks exact score and date ties deterministically by item ID ascending", () => {
    const fixedDate = new Date(Date.now() - 1000 * 60 * 60 * 10).toISOString();
    const itemZ = makeItem({ id: "item-z", published_at: fixedDate, title: "Identical" });
    const itemA = makeItem({ id: "item-a", published_at: fixedDate, title: "Identical" });

    const ranked = rankFeed([itemZ, itemA], baseContext);
    expect(ranked[0].item.id).toBe("item-a");
    expect(ranked[1].item.id).toBe("item-z");
  });
});

describe("filterCandidatePool", () => {
  it("retains items matching followed channels or interest topics via word boundaries", () => {
    const followedItem = makeItem({ id: "1", channel_id: "followed-chan", title: "Random" });
    const topicItem = makeItem({ id: "2", channel_id: "other", title: "Physics lecture" });
    const unrelatedItem = makeItem({ id: "3", channel_id: "other", title: "Cooking recipe" });

    const filtered = filterCandidatePool(
      [followedItem, topicItem, unrelatedItem],
      ["physics"],
      new Set(["followed-chan"])
    );

    expect(filtered.map((i) => i.id)).toEqual(["1", "2"]);
  });
});
