import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  ScrollView,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Search as SearchIcon,
  Compass,
  X,
  CirclePlay,
  Newspaper,
  FileText,
} from "lucide-react-native";
import { SearchResultCard } from "../../src/components/layout/SearchResultCard";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { Chip } from "../../src/components/ui/Chip";
import { StatusState } from "../../src/components/ui/StatusState";
import { useSearch } from "../../src/features/search/hooks";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { colors } from "../../src/theme/colors";
import type { SearchResultType } from "../../src/features/search/types";

const POPULAR_TAGS = [
  "Machine Learning",
  "Distributed Systems",
  "Quantum Computing",
  "Algorithms",
  "Neural Networks",
  "Cryptography",
];

type TypeFilter = "all" | SearchResultType;

export default function Search() {
  const insets = useSafeAreaInsets();
  const {
    query,
    results,
    isSearching,
    error,
    hasSearched,
    runSearch,
    submitSearch,
    clearSearch,
  } = useSearch();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");

  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 78;

  const filteredResults = useMemo(() => {
    if (typeFilter === "all") return results;
    return results.filter((r) => r.type === typeFilter);
  }, [results, typeFilter]);

  const counts = useMemo(() => {
    const c = { youtube: 0, news: 0, paper: 0 };
    for (const r of results) {
      if (r.type in c) c[r.type]++;
    }
    return c;
  }, [results]);

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Search Header */}
        <View className="px-4 pt-3 pb-3 border-b border-slate-200/60 bg-canvas/95">
          <View className="flex-row items-center gap-2 mb-2.5 px-1">
            <View className="w-7 h-7 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
              <Compass size={15} color={colors.brand.indigo} strokeWidth={2} />
            </View>
            <Text className="text-ink text-base font-extrabold tracking-tight">
              Knowledge Search
            </Text>
          </View>

          <View className="flex-row items-center min-h-[48px] bg-card border border-slate-200/80 rounded-2xl pl-3.5 pr-1.5">
            <SearchIcon size={17} color={colors.ink.secondary} strokeWidth={2} />
            <TextInput
              value={query}
              onChangeText={runSearch}
              onSubmitEditing={() => submitSearch()}
              placeholder="Search lectures, articles, arXiv papers..."
              placeholderTextColor={colors.ink.secondary}
              accessibilityLabel="Search lectures, articles, and arXiv papers"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              className="flex-1 text-sm text-ink font-medium ml-2.5 py-2.5"
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => {
                  setTypeFilter("all");
                  clearSearch();
                }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={4}
                className="w-9 h-9 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
              >
                <X size={14} color={colors.ink.secondary} />
              </Pressable>
            ) : null}
          </View>

          {/* Result Filter Chips */}
          {hasSearched && !isSearching && !error && results.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingTop: 10 }}
            >
              <Chip
                compact
                label={`All (${results.length})`}
                isActive={typeFilter === "all"}
                onPress={() => setTypeFilter("all")}
              />
              {counts.youtube > 0 ? (
                <Chip
                  compact
                  label={`Videos (${counts.youtube})`}
                  icon={CirclePlay}
                  isActive={typeFilter === "youtube"}
                  onPress={() =>
                    setTypeFilter(typeFilter === "youtube" ? "all" : "youtube")
                  }
                />
              ) : null}
              {counts.news > 0 ? (
                <Chip
                  compact
                  label={`Articles (${counts.news})`}
                  icon={Newspaper}
                  isActive={typeFilter === "news"}
                  onPress={() =>
                    setTypeFilter(typeFilter === "news" ? "all" : "news")
                  }
                />
              ) : null}
              {counts.paper > 0 ? (
                <Chip
                  compact
                  label={`Papers (${counts.paper})`}
                  icon={FileText}
                  isActive={typeFilter === "paper"}
                  onPress={() =>
                    setTypeFilter(typeFilter === "paper" ? "all" : "paper")
                  }
                />
              ) : null}
            </ScrollView>
          ) : null}
        </View>

        {isSearching ? (
          <StatusState
            mode="loading"
            title="Searching catalog & arXiv..."
            message="Fetching videos, articles, and research papers."
          />
        ) : error ? (
          <View className="flex-1 items-center justify-center px-6">
            <StatusState
              mode="error"
              title="Search unavailable"
              message={error}
              actionLabel="Retry"
              onAction={() => submitSearch()}
            />
          </View>
        ) : !hasSearched ? (
          <ScrollView
            className="flex-1 px-4 pt-4"
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            keyboardShouldPersistTaps="handled"
          >
            <BentoCard variant="lavender" className="p-5 mb-5">
              <View className="w-10 h-10 rounded-2xl bg-card border border-indigo-100 items-center justify-center mb-3">
                <SearchIcon size={18} color={colors.brand.indigo} />
              </View>
              <Text className="text-ink text-base font-extrabold mb-1">
                Search Across Sources
              </Text>
              <Text className="text-ink-secondary text-xs leading-relaxed">
                Discover videos, news articles, and live arXiv research papers interleaved in one unified feed.
              </Text>
            </BentoCard>

            <Text className="text-xs font-extrabold text-ink-secondary uppercase tracking-wider mb-2.5 px-1">
              Popular Topics
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {POPULAR_TAGS.map((tag) => (
                <Chip
                  key={tag}
                  label={tag}
                  onPress={() => {
                    setTypeFilter("all");
                    submitSearch(tag);
                  }}
                />
              ))}
            </View>
          </ScrollView>
        ) : filteredResults.length === 0 ? (
          <View className="flex-1 items-center justify-center px-6">
            <StatusState
              mode="empty"
              icon={SearchIcon}
              title="No results found"
              message={
                typeFilter !== "all"
                  ? `No ${typeFilter} results for "${query}".`
                  : `Nothing matched "${query}". Try a broader term.`
              }
              actionLabel={typeFilter !== "all" ? "Show All Types" : "Clear Search"}
              onAction={() =>
                typeFilter !== "all" ? setTypeFilter("all") : clearSearch()
              }
            />
          </View>
        ) : (
          <FlatList
            data={filteredResults}
            keyExtractor={(item) => `${item.type}-${item.id}`}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: bottomPadding,
            }}
            renderItem={({ item }) => <SearchResultCard item={item} />}
          />
        )}
      </SafeAreaView>
    </AuroraBackground>
  );
}
