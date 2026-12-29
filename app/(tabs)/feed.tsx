import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import {
  CirclePlay,
  Newspaper,
  Inbox,
  Search,
  Sparkles,
  ArrowRight,
  CalendarDays,
  Bookmark,
  Clock,
  SlidersHorizontal,
} from "lucide-react-native";
import { useAuth } from "../../src/features/auth/hooks";
import { useFeed } from "../../src/features/feed/hooks";
import { useFeedStore } from "../../src/features/feed/store";
import { matchesWordBoundary } from "../../src/features/feed/scoring";
import { getUserInterests } from "../../src/features/interests/api";
import {
  getTopicDisplayName,
  getTopicFilterKeywords,
} from "../../src/features/interests/topics";
import { useSchedule, formatLocalDateKey } from "../../src/features/schedule/hooks";
import { ContentCard } from "../../src/components/layout/ContentCard";
import { Chip } from "../../src/components/ui/Chip";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { StatusState } from "../../src/components/ui/StatusState";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import { colors } from "../../src/theme/colors";
import type { ScoredContentItem } from "../../src/features/feed/types";

type SourceFilter = "all" | "youtube" | "news";

const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export default function Feed() {
  const { profile, session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setPendingTutorPrompt = useFeedStore((s) => s.setPendingTutorPrompt);

  const {
    items,
    isLoading,
    isLoadingMore,
    isRefreshing,
    error,
    needsRefresh,
    setNeedsRefresh,
    refresh,
    reload,
    loadMore,
    like,
    save,
    hideItem,
  } = useFeed();

  const {
    items: scheduleItems,
    nextSession,
    completedCount,
    upcomingThisWeekCount,
    refresh: refreshSchedule,
  } = useSchedule();

  const [activeSourceFilter, setActiveSourceFilter] =
    useState<SourceFilter>("all");
  const [activeTopicFilter, setActiveTopicFilter] = useState<string | null>(
    null
  );
  const [userTopics, setUserTopics] = useState<string[]>([]);

  const loadTopics = useCallback(async () => {
    try {
      const topics = await getUserInterests();
      setUserTopics(topics);
    } catch {
      // Non-critical
    }
  }, []);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  useFocusEffect(
    useCallback(() => {
      loadTopics();
      refreshSchedule();
      if (needsRefresh) {
        setNeedsRefresh(false);
        refresh();
      }
    }, [needsRefresh, setNeedsRefresh, refresh, loadTopics, refreshSchedule])
  );

  // Build real 7-day strip from actual study_schedule_items
  const weekDots = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const completedDates = new Set(
      scheduleItems.filter((s) => s.completed).map((s) => s.scheduled_date)
    );
    const plannedDates = new Set(
      scheduleItems.filter((s) => !s.completed).map((s) => s.scheduled_date)
    );

    const start = new Date(today);
    start.setDate(today.getDate() - 3);

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = formatLocalDateKey(d);
      return {
        key,
        label: DAY_LABELS[d.getDay()],
        isToday: i === 3,
        completed: completedDates.has(key),
        planned: plannedDates.has(key),
      };
    });
  }, [scheduleItems]);

  // Apply source + word-boundary topic filters
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const sourceMatch =
        activeSourceFilter === "all" || item.source === activeSourceFilter;
      if (!sourceMatch) return false;

      if (!activeTopicFilter) return true;
      const haystack = `${item.title ?? ""} ${item.description ?? ""}`;
      const keywords = getTopicFilterKeywords(activeTopicFilter);
      return keywords.some((kw) => matchesWordBoundary(haystack, kw));
    });
  }, [items, activeSourceFilter, activeTopicFilter]);

  const savedCount = useMemo(() => items.filter((i) => i.saved).length, [items]);
  const likedCount = useMemo(() => items.filter((i) => i.liked).length, [items]);

  const initials = profile?.full_name
    ? profile.full_name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : session?.user?.email?.[0]?.toUpperCase() ?? "A";

  const firstName =
    profile?.full_name?.trim().split(" ")[0] ||
    session?.user?.email?.split("@")[0] ||
    "Learner";

  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 78;
  const hasFilters = activeSourceFilter !== "all" || activeTopicFilter !== null;

  const handleAskTutor = useCallback(
    (item: ScoredContentItem) => {
      setPendingTutorPrompt(
        `Explain the key concepts from this ${
          item.source === "youtube" ? "video" : "article"
        }: "${item.title}"`
      );
      router.push("/(tabs)/assistant");
    },
    [setPendingTutorPrompt, router]
  );

  const handleRefreshAll = useCallback(async () => {
    await Promise.all([refresh(), loadTopics(), refreshSchedule()]);
  }, [refresh, loadTopics, refreshSchedule]);

  const clearFilters = () => {
    setActiveSourceFilter("all");
    setActiveTopicFilter(null);
  };

  const renderHeader = () => (
    <View className="mb-3">
      {/* Greeting */}
      <View className="mb-3.5 px-0.5">
        <Text className="text-[22px] font-extrabold text-ink tracking-tight">
          Hello, {firstName}
        </Text>
        <Text className="text-xs text-ink-secondary font-medium mt-0.5">
          {userTopics.length > 0
            ? `Tracking ${userTopics.length} topic${userTopics.length === 1 ? "" : "s"} • ${upcomingThisWeekCount} upcoming session${upcomingThisWeekCount === 1 ? "" : "s"}`
            : "Choose topics to personalize your daily learning stream"}
        </Text>
      </View>

      {/* Hero Bento Card: Real Next Study Session */}
      <BentoCard variant="lavender" className="p-5 mb-3">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center gap-1.5 bg-card/90 border border-slate-200/60 px-2.5 py-1 rounded-full">
            <CalendarDays size={11} color={colors.brand.indigo} strokeWidth={2.2} />
            <Text className="text-[10px] font-bold text-indigo-700 uppercase tracking-wide">
              {nextSession ? "Next Study Session" : "Study Planner"}
            </Text>
          </View>
          {scheduleItems.length > 0 ? (
            <Text className="text-xs font-bold text-ink">
              {completedCount}/{scheduleItems.length} Done
            </Text>
          ) : null}
        </View>

        {nextSession ? (
          <>
            <Text
              className="text-base font-extrabold text-ink leading-snug mb-1"
              numberOfLines={2}
            >
              {nextSession.title}
            </Text>
            <View className="flex-row items-center flex-wrap gap-2 mb-3.5">
              <Text className="text-xs text-brand-indigo font-semibold">
                {nextSession.topic}
              </Text>
              <Text className="text-slate-300 text-xs">•</Text>
              <View className="flex-row items-center gap-1">
                <Clock size={11} color={colors.ink.secondary} />
                <Text className="text-xs text-ink-secondary font-medium">
                  {nextSession.duration_minutes}m
                </Text>
              </View>
              <Text className="text-slate-300 text-xs">•</Text>
              <Text className="text-xs text-ink-secondary font-medium">
                {nextSession.scheduled_date}
              </Text>
            </View>
          </>
        ) : (
          <Text className="text-xs text-slate-700 leading-relaxed mb-3.5">
            Generate a personalized study plan tailored to your interests and recent activity.
          </Text>
        )}

        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-2">
            {weekDots.map((dot) => (
              <View key={dot.key} className="items-center gap-1">
                <View
                  className={`w-4 h-4 rounded-full items-center justify-center ${
                    dot.completed
                      ? "bg-emerald-500"
                      : dot.planned
                      ? "bg-indigo-200 border border-indigo-400"
                      : dot.isToday
                      ? "bg-card border border-slate-500"
                      : "bg-card/80 border border-slate-300"
                  }`}
                >
                  {dot.completed ? (
                    <View className="w-1.5 h-1.5 rounded-full bg-white" />
                  ) : null}
                </View>
                <Text
                  className={`text-[10px] font-bold ${
                    dot.isToday ? "text-ink" : "text-ink-secondary"
                  }`}
                >
                  {dot.label}
                </Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => router.push("/study-schedule")}
            accessibilityRole="button"
            accessibilityLabel={nextSession ? "Open study plan" : "Plan your study week"}
            hitSlop={4}
            className="min-h-[40px] flex-row items-center gap-1.5 bg-ink px-4 py-2 rounded-full active:bg-slate-800"
          >
            <Text className="text-xs font-bold text-white">
              {nextSession ? "Open Plan" : "Plan Week"}
            </Text>
            <ArrowRight size={12} color={colors.ink.white} strokeWidth={2.2} />
          </Pressable>
        </View>
      </BentoCard>

      {/* 2-Column Real Quick-Action Bento Tiles */}
      <View className="flex-row gap-3 mb-4">
        <BentoCard
          variant="sky"
          className="flex-1 p-4"
          accessibilityLabel="Open AI Study Guide"
          onPress={() => router.push("/(tabs)/assistant")}
        >
          <View className="w-8 h-8 rounded-xl bg-card border border-indigo-100 items-center justify-center mb-2">
            <Sparkles size={15} color={colors.brand.indigo} strokeWidth={2} />
          </View>
          <Text className="text-xs font-extrabold text-ink">
            AI Study Guide
          </Text>
          <Text className="text-[11px] text-ink-secondary mt-0.5 leading-4">
            Summarize feed or quiz yourself
          </Text>
        </BentoCard>

        <BentoCard
          variant="mint"
          className="flex-1 p-4"
          accessibilityLabel="Open your saved and liked library"
          onPress={() => router.push("/(tabs)/profile")}
        >
          <View className="w-8 h-8 rounded-xl bg-card border border-emerald-100 items-center justify-center mb-2">
            <Bookmark size={15} color="#059669" strokeWidth={2} />
          </View>
          <Text className="text-xs font-extrabold text-ink">
            Your Library
          </Text>
          <Text className="text-[11px] text-ink-secondary mt-0.5 leading-4">
            {savedCount} saved • {likedCount} liked
          </Text>
        </BentoCard>
      </View>

      {/* Stream Header & Filter Pills */}
      <View className="mt-1 mb-1">
        <View className="flex-row items-center justify-between mb-2 px-0.5">
          <Text className="text-base font-extrabold text-ink tracking-tight">
            Curated Feed
          </Text>
          <Text className="text-xs font-bold text-brand-indigo">
            {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "item" : "items"}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
        >
          <Chip
            label="All"
            compact
            isActive={!hasFilters}
            onPress={clearFilters}
          />
          <Chip
            label="Videos"
            compact
            isActive={activeSourceFilter === "youtube"}
            icon={CirclePlay}
            onPress={() =>
              setActiveSourceFilter(
                activeSourceFilter === "youtube" ? "all" : "youtube"
              )
            }
          />
          <Chip
            label="Articles"
            compact
            isActive={activeSourceFilter === "news"}
            icon={Newspaper}
            onPress={() =>
              setActiveSourceFilter(
                activeSourceFilter === "news" ? "all" : "news"
              )
            }
          />
          {userTopics.map((topic) => (
            <Chip
              key={topic}
              label={getTopicDisplayName(topic)}
              compact
              isActive={activeTopicFilter === topic}
              onPress={() =>
                setActiveTopicFilter(
                  activeTopicFilter === topic ? null : topic
                )
              }
            />
          ))}
        </ScrollView>
      </View>
    </View>
  );

  const renderEmpty = () => {
    if (isLoading) {
      return (
        <StatusState
          mode="loading"
          compact
          title="Loading your feed..."
          message="Ranking videos and articles based on your topics."
        />
      );
    }

    if (error) {
      return (
        <StatusState
          mode="error"
          compact
          title="Couldn't load your feed"
          message={error}
          actionLabel="Retry"
          onAction={reload}
        />
      );
    }

    if (items.length > 0 && hasFilters) {
      return (
        <StatusState
          mode="empty"
          compact
          icon={Inbox}
          title="No matching items"
          message="No feed items matched the active filter."
          actionLabel="Clear Filters"
          onAction={clearFilters}
        />
      );
    }

    return (
      <StatusState
        mode="empty"
        compact
        icon={SlidersHorizontal}
        title="Your feed is empty"
        message="Pick topics or follow YouTube channels to populate your personalized stream."
        actionLabel="Manage Topics"
        onAction={() => router.push("/manage-interests")}
        actionVariant="primary"
      />
    );
  };

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Top Header Bar */}
        <View className="px-4 pt-2 pb-2.5 flex-row justify-between items-center bg-canvas/95 border-b border-slate-200/60">
          <Pressable
            onPress={() => router.push("/(tabs)/search")}
            accessibilityRole="button"
            accessibilityLabel="Search videos, papers, and articles"
            className="flex-1 min-h-[44px] mr-3 flex-row items-center bg-card border border-slate-200/80 rounded-2xl px-3.5 py-2.5 active:bg-slate-50"
          >
            <Search size={15} color={colors.ink.secondary} strokeWidth={2} />
            <Text className="ml-2 text-xs text-ink-secondary font-medium flex-1" numberOfLines={1}>
              Search videos, papers, articles...
            </Text>
          </Pressable>

          <View className="flex-row items-center gap-2">
            <AnimatedPressable
              onPress={() => router.push("/manage-interests")}
              accessibilityRole="button"
              accessibilityLabel="Manage topics"
              className="w-11 h-11 rounded-2xl bg-card border border-slate-200/80 items-center justify-center"
            >
              <SlidersHorizontal size={16} color={colors.ink.secondary} strokeWidth={1.9} />
            </AnimatedPressable>

            <AnimatedPressable
              onPress={() => router.push("/(tabs)/profile")}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center"
            >
              <Text className="text-indigo-700 text-xs font-extrabold">
                {initials}
              </Text>
            </AnimatedPressable>
          </View>
        </View>

        <FlashList
          data={isLoading ? [] : filteredItems}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 14,
            paddingBottom: bottomPadding,
          }}
          renderItem={({ item, index }) => (
            <ContentCard
              item={item}
              index={index}
              onLike={() => like(item.id, item.liked)}
              onSave={() => save(item.id, item.saved)}
              onAskTutor={handleAskTutor}
              onDismiss={hideItem}
            />
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            isLoadingMore ? (
              <View className="py-4 items-center">
                <ActivityIndicator size="small" color={colors.brand.indigo} />
              </View>
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefreshAll}
              tintColor={colors.ink.primary}
              colors={[colors.ink.primary]}
              progressBackgroundColor={colors.card.DEFAULT}
            />
          }
        />
      </SafeAreaView>
    </AuroraBackground>
  );
}
