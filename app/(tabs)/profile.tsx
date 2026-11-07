import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Alert, ActivityIndicator, Image, Pressable } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Settings,
  Bell,
  Bookmark,
  SlidersHorizontal,
  CalendarDays,
  HardDrive,
  ChevronRight,
  Flame,
  Sparkles,
} from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useAuth } from "../../src/features/auth/hooks";
import { useFeed } from "../../src/features/feed/hooks";
import { getUserInterests } from "../../src/features/interests/api";
import { useSchedule } from "../../src/features/schedule/hooks";
import { useStorage } from "../../src/features/storage/hooks";
import { Button } from "../../src/components/ui/Button";
import { ContentCard } from "../../src/components/layout/ContentCard";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";

const TOTAL_QUOTA_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB

function formatStorageSize(bytes: number): string {
  if (bytes <= 0) return "0 GB";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 0.05) {
    return `${gb.toFixed(2)} GB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export default function Profile() {
  const { profile, session, signOut } = useAuth();
  const { items, like, save } = useFeed();
  const { upcomingThisWeekCount } = useSchedule();
  const { totalUsedBytes } = useStorage();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [topics, setTopics] = useState<string[]>([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(true);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const result = await getUserInterests();
        if (isMounted) setTopics(result);
      } catch {
        // Non-critical
      } finally {
        if (isMounted) setIsLoadingTopics(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const savedItems = items.filter((item) => item.saved).slice(0, 3);
  const likedItemsCount = items.filter((item) => item.liked).length;
  const savedItemsCount = items.filter((item) => item.saved).length;

  const initials = profile?.full_name
    ? profile.full_name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : session?.user?.email?.[0]?.toUpperCase() ?? "A";

  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 72;

  const storagePercent = Math.min(
    100,
    Math.max(0, (totalUsedBytes / TOTAL_QUOTA_BYTES) * 100)
  );

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Soft Modern Bento Header */}
        <View className="h-14 flex-row justify-between items-center px-5 border-b border-black/[0.04] bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2">
            <View className="w-2 h-2 rounded-full bg-indigo-600 shadow-xs" />
            <Text className="text-[#0F172A] text-base font-extrabold tracking-tight">Learner Identity</Text>
          </View>

          <View className="flex-row items-center gap-2">
            <AnimatedPressable
              onPress={() => Alert.alert("Notifications", "No new notifications.")}
              className="w-8 h-8 rounded-full bg-white border border-black/[0.04] items-center justify-center shadow-xs active:bg-slate-50"
              hitSlop={8}
            >
              <Bell size={14} color="#64748B" strokeWidth={1.8} />
            </AnimatedPressable>
            <AnimatedPressable
              onPress={() => Alert.alert("Settings", "App preferences (stub).")}
              className="w-8 h-8 rounded-full bg-white border border-black/[0.04] items-center justify-center shadow-xs active:bg-slate-50"
              hitSlop={8}
            >
              <Settings size={14} color="#64748B" strokeWidth={1.8} />
            </AnimatedPressable>
          </View>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: bottomPadding }}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Profile Bento Tile */}
          <View className="px-4 mt-4 mb-4">
            <BentoCard variant="lavender" className="p-6 items-center">
              <View className="w-20 h-20 rounded-3xl bg-white border-2 border-white items-center justify-center mb-3 shadow-md">
                <Text className="text-indigo-600 text-2xl font-black">{initials}</Text>
              </View>
              <Text className="text-xl font-extrabold text-[#0F172A] tracking-tight">
                {profile?.full_name ?? "Alphadex Learner"}
              </Text>
              <Text className="text-[#64748B] text-xs font-medium mt-0.5">
                {session?.user?.email}
              </Text>

              {/* Status Badge */}
              <View className="mt-3 flex-row items-center gap-1.5 bg-white/90 border border-black/[0.04] px-3 py-1 rounded-full shadow-xs">
                <Sparkles size={11} color="#4F46E5" />
                <Text className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
                  Pro Scholar • Level 4
                </Text>
              </View>
            </BentoCard>
          </View>

          {/* Bento Stats Row */}
          <View className="px-4 mb-5">
            <View className="bg-white rounded-3xl p-4 border border-black/[0.04] shadow-sm flex-row items-center">
              <View className="flex-1 items-center border-r border-slate-100">
                <Text className="text-xl font-extrabold text-[#0F172A]">{savedItemsCount}</Text>
                <Text className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mt-0.5">
                  Saved
                </Text>
              </View>
              <View className="flex-1 items-center border-r border-slate-100">
                <Text className="text-xl font-extrabold text-[#0F172A]">{likedItemsCount}</Text>
                <Text className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mt-0.5">
                  Liked
                </Text>
              </View>
              <View className="flex-1 items-center">
                <View className="flex-row items-center gap-1">
                  <Text className="text-xl font-extrabold text-[#0F172A]">14</Text>
                  <Flame size={14} color="#F97316" fill="#F97316" />
                </View>
                <Text className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mt-0.5">
                  Day Streak
                </Text>
              </View>
            </View>
          </View>

          {/* Learner Hub Bento Section */}
          <View className="px-4 mb-5">
            <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
              Learner Hub
            </Text>

            <View className="gap-2.5">
              {/* Card 1: Study Topics / Interests */}
              <Pressable
                onPress={() => router.push("/manage-interests")}
                className="bg-white border border-black/[0.04] rounded-3xl p-4 active:bg-slate-50 shadow-xs"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center flex-1 mr-2">
                    <View className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mr-3">
                      <SlidersHorizontal size={18} color="#4F46E5" strokeWidth={2} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-[#0F172A]">
                        Curated Topics
                      </Text>
                      <Text className="text-xs text-[#64748B] mt-0.5">
                        {isLoadingTopics
                          ? "Loading topics..."
                          : `${topics.length} topic${topics.length === 1 ? "" : "s"} active`}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color="#94A3B8" />
                </View>

                {topics.length > 0 && (
                  <View className="flex-row flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-100">
                    {topics.slice(0, 4).map((topic) => (
                      <View
                        key={topic}
                        className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/70"
                      >
                        <Text className="text-[11px] font-semibold text-[#0F172A]">
                          {topic}
                        </Text>
                      </View>
                    ))}
                    {topics.length > 4 && (
                      <View className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100">
                        <Text className="text-[11px] font-bold text-indigo-700">
                          +{topics.length - 4} more
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </Pressable>

              {/* Card 2: Study Schedule */}
              <Pressable
                onPress={() => router.push("/study-schedule")}
                className="bg-white border border-black/[0.04] rounded-3xl p-4 active:bg-slate-50 shadow-xs"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center flex-1 mr-2">
                    <View className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 items-center justify-center mr-3">
                      <CalendarDays size={18} color="#10B981" strokeWidth={2} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-[#0F172A]">
                        Study Schedule
                      </Text>
                      <Text className="text-xs text-[#64748B] mt-0.5">
                        {upcomingThisWeekCount > 0
                          ? `${upcomingThisWeekCount} session${upcomingThisWeekCount === 1 ? "" : "s"} planned this week`
                          : "No sessions planned this week"}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color="#94A3B8" />
                </View>
              </Pressable>

              {/* Card 3: Cloud Storage */}
              <Pressable
                onPress={() => router.push("/my-storage")}
                className="bg-white border border-black/[0.04] rounded-3xl p-4 active:bg-slate-50 shadow-xs"
              >
                <View className="flex-row items-center justify-between mb-2">
                  <View className="flex-row items-center flex-1 mr-2">
                    <View className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-100 items-center justify-center mr-3">
                      <HardDrive size={18} color="#F59E0B" strokeWidth={2} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-[#0F172A]">
                        Cloud Storage
                      </Text>
                      <Text className="text-xs font-semibold text-[#64748B] mt-0.5">
                        {formatStorageSize(totalUsedBytes)} of 5.0 GB used
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color="#94A3B8" />
                </View>

                {/* Storage Usage Bar */}
                <View className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                  <View
                    className="h-full rounded-full bg-[#4F46E5]"
                    style={{ width: `${Math.max(storagePercent, 2)}%` }}
                  />
                </View>
              </Pressable>
            </View>
          </View>

          {/* Saved Content Section */}
          <View className="px-4 mb-6">
            <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
              Saved Archive ({savedItemsCount})
            </Text>

            {savedItems.length === 0 ? (
              <View className="bg-white border border-black/[0.04] rounded-3xl p-6 items-center justify-center shadow-xs">
                <Bookmark size={22} color="#94A3B8" strokeWidth={1.5} className="mb-2" />
                <Text className="text-[#64748B] text-xs font-medium">No saved content in archive.</Text>
              </View>
            ) : (
              <View>
                {savedItems.map((item, idx) => (
                  <ContentCard
                    key={item.id}
                    item={item}
                    index={idx}
                    onLike={() => like(item.id, item.liked)}
                    onSave={() => save(item.id, item.saved)}
                  />
                ))}
              </View>
            )}
          </View>

          {/* Sign Out Action */}
          <View className="px-4">
            <Button label="Sign Out" onPress={signOut} variant="destructive" />
          </View>

          {/* App Branding Footer */}
          <View className="items-center mt-6 mb-4">
            <Image
              source={require("../../assets/logo.png")}
              style={{ width: 32, height: 32, borderRadius: 8, marginBottom: 6 }}
              resizeMode="cover"
            />
            <Text className="text-[#94A3B8] text-xs font-semibold">Alphadex • Soft Bento v2.0</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </AuroraBackground>
  );
}