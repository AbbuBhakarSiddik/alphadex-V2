import React, { useState } from "react";
import { View, Text, ActivityIndicator, FlatList, Pressable } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Search as SearchIcon, Sparkles, BookOpen, Compass, X } from "lucide-react-native";
import { TextField } from "../../src/components/ui/TextField";
import { SearchResultCard } from "../../src/components/layout/SearchResultCard";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { Chip } from "../../src/components/ui/Chip";
import { useSearch } from "../../src/features/search/hooks";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";

const POPULAR_TAGS = [
  "Distributed Systems",
  "LLM Fine-Tuning",
  "React Native 0.86",
  "Graph Neural Networks",
  "PostgreSQL Indexing",
  "Rust Memory Safety",
];

export default function Search() {
  const insets = useSafeAreaInsets();
  const { query, results, isSearching, error, hasSearched, runSearch } = useSearch();

  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 72;

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Soft Bento Search Header */}
        <View className="px-5 pt-3 pb-2 border-b border-black/[0.04] bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2 mb-2">
            <View className="w-6 h-6 rounded-lg bg-indigo-50 items-center justify-center">
              <Compass size={14} color="#4F46E5" />
            </View>
            <Text className="text-[#0F172A] text-base font-extrabold tracking-tight">
              Knowledge Index
            </Text>
          </View>

          <TextField
            label=""
            value={query}
            onChangeText={runSearch}
            placeholder="Search code walkthroughs, arXiv papers, topics..."
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>

        {isSearching ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#0F172A" size="large" />
            <Text className="text-[#64748B] text-xs font-medium mt-3">
              Searching distributed index...
            </Text>
          </View>
        ) : error ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-rose-500 text-sm font-semibold text-center">{error}</Text>
          </View>
        ) : !hasSearched ? (
          <View className="flex-1 px-5 pt-4">
            {/* Quick Explore Bento Tile */}
            <BentoCard variant="lavender" className="p-5 mb-5">
              <View className="w-10 h-10 rounded-2xl bg-white border border-black/[0.04] items-center justify-center mb-3 shadow-xs">
                <SearchIcon size={18} color="#4F46E5" />
              </View>
              <Text className="text-[#0F172A] text-base font-bold mb-1">
                Cross-Platform Knowledge Graph
              </Text>
              <Text className="text-[#64748B] text-xs leading-relaxed">
                Search verified computer science repositories, video lectures, and technical papers across all your selected disciplines.
              </Text>
            </BentoCard>

            <Text className="text-xs font-bold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
              Popular Topics
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {POPULAR_TAGS.map((tag) => (
                <Chip
                  key={tag}
                  label={tag}
                  onPress={() => runSearch(tag)}
                />
              ))}
            </View>
          </View>
        ) : results.length === 0 ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-[#64748B] text-sm text-center">
              No results found for "{query}".
            </Text>
          </View>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(item) => item.id}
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