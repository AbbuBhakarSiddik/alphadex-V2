import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Image,
  Pressable,
  Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import {
  CirclePlay,
  Newspaper,
  Inbox,
  Flame,
  Search,
  Play,
  Radio,
  Users,
  Brain,
  Sparkles,
  ArrowRight,
  MessageSquare,
  CheckCircle2,
} from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../../src/features/auth/hooks";
import { useFeed } from "../../src/features/feed/hooks";
import { getUserInterests } from "../../src/features/interests/api";
import { ContentCard } from "../../src/components/layout/ContentCard";
import { Chip } from "../../src/components/ui/Chip";
import { Button } from "../../src/components/ui/Button";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";

type SourceFilter = "all" | "youtube" | "news";

const WEEK_DAYS = [
  { day: "M", completed: true },
  { day: "T", completed: true },
  { day: "W", completed: true },
  { day: "T", completed: true },
  { day: "F", completed: true },
  { day: "S", completed: false },
  { day: "S", completed: false },
];

export default function Feed() {
  const { profile, session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    items,
    isLoading,
    isRefreshing,
    error,
    needsRefresh,
    setNeedsRefresh,
    refresh,
    like,
    save,
  } = useFeed();

  const [activeSourceFilter, setActiveSourceFilter] = useState<SourceFilter>("all");
  const [activeTopicFilter, setActiveTopicFilter] = useState<string | null>(null);
  const [userTopics, setUserTopics] = useState<string[]>([]);

  // Load user interests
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
      if (needsRefresh) {
        setNeedsRefresh(false);
        loadTopics();
        refresh();
      }
    }, [needsRefresh, setNeedsRefresh, refresh, loadTopics])
  );

  // Apply source + topic filters
  const filteredItems = items.filter((item) => {
    const sourceMatch =
      activeSourceFilter === "all" || item.source === activeSourceFilter;
    const topicMatch =
      !activeTopicFilter ||
      `${item.title ?? ""} ${item.description ?? ""}`
        .toLowerCase()
        .includes(activeTopicFilter.toLowerCase());
    return sourceMatch && topicMatch;
  });

  const initials = profile?.full_name
    ? profile.full_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : session?.user?.email?.[0]?.toUpperCase() ?? "A";

  const hasContent = !isLoading && !error && items.length > 0;
  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 72;

  // Header Component containing the Soft Modern Bento Grid Modules
  const renderBentoDashboardHeader = () => (
    <View className="mb-4">
      {/* ── 1. Hero Bento Tile (Full Width): Continue Learning ── */}
      <BentoCard variant="lavender" className="p-5 mb-3.5">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center gap-1.5 bg-white/90 border border-black/[0.04] px-2.5 py-1 rounded-full shadow-xs">
            <Sparkles size={11} color="#4F46E5" />
            <Text className="text-[10px] font-bold text-indigo-600 uppercase tracking-wide">
              Ongoing Path • Mod 4 of 6
            </Text>
          </View>
          <Text className="text-xs font-bold text-[#0F172A]">68% Completed</Text>
        </View>

        <Text className="text-lg font-extrabold text-[#0F172A] leading-tight mb-1">
          System Architecture & Microservices
        </Text>
        <Text className="text-xs text-[#64748B] mb-3.5">
          Lesson 12: Event-driven consensus & message brokers
        </Text>

        {/* Active Progress Bar */}
        <View className="w-full h-2 bg-slate-200/70 rounded-full overflow-hidden mb-4">
          <LinearGradient
            colors={["#4F46E5", "#06B6D4"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ width: "68%", height: "100%", borderRadius: 9999 }}
          />
        </View>

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <CheckCircle2 size={13} color="#10B981" />
            <Text className="text-[11px] font-medium text-[#64748B]">
              4 lessons finished today
            </Text>
          </View>

          <Pressable
            onPress={() => router.push("/(tabs)/assistant")}
            className="flex-row items-center gap-1.5 bg-[#0F172A] px-4 py-2 rounded-full active:bg-slate-800 shadow-xs"
          >
            <Play size={11} color="#FFFFFF" fill="#FFFFFF" />
            <Text className="text-xs font-bold text-white tracking-wide">
              Resume
            </Text>
          </Pressable>
        </View>
      </BentoCard>

      {/* ── 2. Secondary Action Tile (Full Width): Live Session / Class ── */}
      <BentoCard variant="peach" className="p-4 mb-3.5">
        <View className="flex-row items-center justify-between mb-2">
          {/* Live indicator badge */}
          <View className="flex-row items-center gap-1.5 bg-rose-500 px-2.5 py-0.5 rounded-full shadow-xs">
            <Radio size={10} color="#FFFFFF" />
            <Text className="text-[9px] font-extrabold text-white uppercase tracking-wider">
              LIVE NOW
            </Text>
          </View>

          {/* Active learner count */}
          <View className="flex-row items-center gap-1 bg-white/80 px-2 py-0.5 rounded-full border border-black/[0.04]">
            <Users size={11} color="#F97316" />
            <Text className="text-[11px] font-bold text-[#0F172A]">
              428 Learners
            </Text>
          </View>
        </View>

        <Text className="text-sm font-bold text-[#0F172A] leading-snug mb-1">
          Interactive Algorithms: Graph Traversal & Dijkstra in Real-Time
        </Text>
        <Text className="text-[11px] text-[#64748B] mb-3">
          Hosted by Dr. Aris Thorne • Q&A open for participants
        </Text>

        <Pressable
          onPress={() => router.push("/(tabs)/global-chat")}
          className="w-full py-2.5 bg-white border border-black/[0.06] rounded-2xl items-center justify-center flex-row gap-2 active:bg-amber-50/50 shadow-xs"
        >
          <Text className="text-xs font-bold text-[#0F172A]">
            Join Live Room →
          </Text>
        </Pressable>
      </BentoCard>

      {/* ── 3. 2-Column Split Bento Tiles (50/50 Grid) ── */}
      <View className="flex-row gap-3 mb-3.5">
        {/* Left: Active Recall Flashcard Widget */}
        <BentoCard variant="sky" className="flex-1 p-4 justify-between">
          <View>
            <View className="w-8 h-8 rounded-xl bg-indigo-100/70 items-center justify-center mb-2">
              <Brain size={16} color="#4F46E5" />
            </View>
            <Text className="text-xs font-extrabold text-[#0F172A] leading-tight">
              Active Recall
            </Text>
            <Text className="text-[11px] text-indigo-600 font-bold mt-0.5">
              18 Cards Due
            </Text>
            <Text className="text-[10px] text-[#64748B] mt-1 leading-snug">
              Spaced repetition daily streak
            </Text>
          </View>

          <Pressable
            onPress={() => router.push("/(tabs)/assistant")}
            className="mt-3 bg-[#0F172A] py-2 px-3 rounded-xl items-center justify-center active:bg-slate-800"
          >
            <Text className="text-white text-[11px] font-bold">Start</Text>
          </Pressable>
        </BentoCard>

        {/* Right: XP / Daily Habit Tracker */}
        <BentoCard variant="mint" className="flex-1 p-4 justify-between">
          <View>
            <View className="flex-row items-center justify-between mb-2">
              <View className="w-8 h-8 rounded-xl bg-emerald-100/70 items-center justify-center">
                <Flame size={16} color="#059669" fill="#059669" />
              </View>
              <Text className="text-[10px] font-bold text-emerald-700 bg-emerald-100/60 px-1.5 py-0.5 rounded">
                +450 XP
              </Text>
            </View>
            <Text className="text-xs font-extrabold text-[#0F172A] leading-tight">
              Habit Tracker
            </Text>
            <Text className="text-[10px] text-[#64748B] mt-0.5">
              5 of 7 days target met
            </Text>

            {/* Weekly activity dots */}
            <View className="flex-row justify-between items-center mt-2.5 px-0.5">
              {WEEK_DAYS.map((w, idx) => (
                <View key={idx} className="items-center gap-1">
                  <View
                    className={`w-4 h-4 rounded-full items-center justify-center ${
                      w.completed
                        ? "bg-emerald-500 shadow-xs"
                        : "bg-slate-200/80"
                    }`}
                  >
                    {w.completed && (
                      <View className="w-1.5 h-1.5 rounded-full bg-white" />
                    )}
                  </View>
                  <Text className="text-[9px] font-bold text-[#64748B]">
                    {w.day}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View className="mt-3">
            <Text className="text-[10px] text-center font-bold text-emerald-700">
              Weekly Streak Active 🔥
            </Text>
          </View>
        </BentoCard>
      </View>

      {/* ── 4. Tertiary Tile (Full Width): Community Forum Snippet ── */}
      <BentoCard variant="rose" className="p-4 mb-3.5">
        <View className="flex-row items-center justify-between mb-1.5">
          <View className="flex-row items-center gap-1.5">
            <MessageSquare size={13} color="#E11D48" />
            <Text className="text-[11px] font-extrabold text-rose-700 uppercase tracking-wide">
              Peer Discussion • Trending
            </Text>
          </View>
          <View className="bg-rose-500 px-2 py-0.5 rounded-full">
            <Text className="text-[9px] font-bold text-white">4 New</Text>
          </View>
        </View>

        <Text className="text-xs font-bold text-[#0F172A] leading-snug mb-2">
          "How are you optimizing query latency with vector embeddings?"
        </Text>

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center">
            {["A", "B", "K"].map((letter, i) => (
              <View
                key={i}
                className="w-5 h-5 rounded-full bg-white border border-slate-200 items-center justify-center -ml-1 first:ml-0 shadow-xs"
              >
                <Text className="text-[9px] font-bold text-[#0F172A]">
                  {letter}
                </Text>
              </View>
            ))}
            <Text className="text-[10px] text-[#64748B] ml-2 font-medium">
              38 peers replied
            </Text>
          </View>

          <Pressable
            onPress={() => router.push("/(tabs)/global-chat")}
            className="flex-row items-center gap-1"
          >
            <Text className="text-[11px] font-bold text-[#0F172A]">
              View Thread
            </Text>
            <ArrowRight size={12} color="#0F172A" />
          </Pressable>
        </View>
      </BentoCard>

      {/* ── 5. Stream Category Filter Pills ── */}
      <View className="mt-2 mb-1">
        <View className="flex-row items-center justify-between mb-2 px-1">
          <Text className="text-base font-extrabold text-[#0F172A] tracking-tight">
            Curated Knowledge Feed
          </Text>
          <Text className="text-xs font-bold text-[#4F46E5]">
            {filteredItems.length} Lessons
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
        >
          <Chip
            label="All"
            isActive={activeSourceFilter === "all" && activeTopicFilter === null}
            onPress={() => {
              setActiveSourceFilter("all");
              setActiveTopicFilter(null);
            }}
          />
          <Chip
            label="Videos"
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
              label={topic.charAt(0).toUpperCase() + topic.slice(1)}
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

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* ── Top Header Bar ── */}
        <View className="px-4 pt-2 pb-3 flex-row justify-between items-center bg-[#F9F9FB]/90 border-b border-black/[0.04]">
          {/* Quick Search Bar Pill */}
          <Pressable
            onPress={() => router.push("/(tabs)/search")}
            className="flex-1 mr-3 flex-row items-center bg-white border border-black/[0.06] rounded-2xl px-3.5 py-2.5 shadow-xs active:bg-slate-50"
          >
            <Search size={15} color="#94A3B8" strokeWidth={2} />
            <Text className="ml-2 text-xs text-[#94A3B8] font-medium flex-1">
              Search paths, quizzes...
            </Text>
          </Pressable>

          {/* Gamified Fire-Badge Streak Counter Pill */}
          <View className="flex-row items-center gap-2">
            <View className="flex-row items-center bg-white border border-black/[0.04] px-3 py-1.5 rounded-full shadow-xs">
              <Flame size={14} color="#F97316" fill="#F97316" />
              <Text className="ml-1 text-xs font-extrabold text-[#0F172A]">
                12 Days
              </Text>
            </View>

            {/* User Avatar with initials */}
            <AnimatedPressable
              onPress={() => router.push("/(tabs)/profile")}
              className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center shadow-xs"
              hitSlop={6}
            >
              <Text className="text-indigo-700 text-xs font-extrabold">
                {initials}
              </Text>
            </AnimatedPressable>
          </View>
        </View>

        {/* ── Main Feed & Bento Dashboard Stream ── */}
        <FlashList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderBentoDashboardHeader}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: bottomPadding,
          }}
          renderItem={({ item, index }) => (
            <ContentCard
              item={item}
              index={index}
              onLike={() => like(item.id, item.liked)}
              onSave={() => save(item.id, item.saved)}
            />
          )}
          ListEmptyComponent={
            isLoading ? null : (
              <View className="bg-white rounded-3xl p-6 border border-black/[0.04] items-center my-4">
                <Inbox size={36} color="#94A3B8" strokeWidth={1.5} className="mb-2" />
                <Text className="text-[#0F172A] text-sm font-bold mb-1">
                  Feed is up to date
                </Text>
                <Text className="text-[#64748B] text-xs text-center mb-4 max-w-[240px]">
                  Explore new learning topics to populate more daily bento cards.
                </Text>
                <View className="w-44">
                  <Button
                    label="Manage Topics"
                    onPress={() => router.push("/manage-interests")}
                    size="sm"
                  />
                </View>
              </View>
            )
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor="#0F172A"
              colors={["#0F172A"]}
              progressBackgroundColor="#FFFFFF"
            />
          }
        />
      </SafeAreaView>
    </AuroraBackground>
  );
}
