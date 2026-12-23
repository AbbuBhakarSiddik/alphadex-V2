import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Alert,
  Image,
  Pressable,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Settings,
  Bell,
  Bookmark,
  SlidersHorizontal,
  CalendarDays,
  HardDrive,
  ChevronRight,
  X,
  ShieldCheck,
} from "lucide-react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../src/features/auth/hooks";
import { useFeed } from "../../src/features/feed/hooks";
import { useFeedStore } from "../../src/features/feed/store";
import { getUserInterests } from "../../src/features/interests/api";
import { getTopicDisplayName } from "../../src/features/interests/topics";
import { useSchedule } from "../../src/features/schedule/hooks";
import { useStorage } from "../../src/features/storage/hooks";
import { TOTAL_QUOTA_BYTES } from "../../src/features/storage/api";
import { Button } from "../../src/components/ui/Button";
import { ContentCard } from "../../src/components/layout/ContentCard";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { AnimatedPressable } from "../../src/components/animations/AnimatedPressable";
import type { ScoredContentItem } from "../../src/features/feed/types";

function formatStorageSize(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 0.05) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 0.1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default function Profile() {
  const { profile, session, isAdmin, signOut, updateProfile } = useAuth();
  const { items, like, save } = useFeed();
  const setPendingTutorPrompt = useFeedStore((s) => s.setPendingTutorPrompt);
  const {
    items: scheduleItems,
    upcomingThisWeekCount,
    completedCount,
    refresh: refreshSchedule,
  } = useSchedule();
  const { totalUsedBytes, refresh: refreshStorage } = useStorage();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [topics, setTopics] = useState<string[]>([]);
  const [isLoadingTopics, setIsLoadingTopics] = useState(true);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editName, setEditName] = useState(profile?.full_name ?? "");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [isBellOpen, setIsBellOpen] = useState(false);

  const loadTopics = useCallback(async () => {
    setIsLoadingTopics(true);
    try {
      const result = await getUserInterests();
      setTopics(result);
    } catch {
      // Non-critical
    } finally {
      setIsLoadingTopics(false);
    }
  }, []);

  // Reload live data every time user returns to Profile from sub-screens
  useFocusEffect(
    useCallback(() => {
      loadTopics();
      refreshSchedule();
      refreshStorage();
    }, [loadTopics, refreshSchedule, refreshStorage])
  );

  const savedItems = items.filter((item) => item.saved);
  const likedItemsCount = items.filter((item) => item.liked).length;
  const savedItemsCount = savedItems.length;

  const upcomingSessions = scheduleItems.filter((s) => !s.completed).slice(0, 5);

  const displayName =
    profile?.full_name?.trim() ||
    session?.user?.email?.split("@")[0] ||
    "Alphadex Learner";

  const initials = profile?.full_name
    ? profile.full_name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : session?.user?.email?.[0]?.toUpperCase() ?? "A";

  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 82;

  const storagePercent =
    totalUsedBytes <= 0
      ? 0
      : Math.min(100, (totalUsedBytes / TOTAL_QUOTA_BYTES) * 100);

  const handleOpenEdit = () => {
    setEditName(profile?.full_name ?? "");
    setIsEditOpen(true);
  };

  const handleSaveProfile = async () => {
    const trimmed = editName.trim();
    if (!trimmed) {
      Alert.alert("Required", "Please enter your display name.");
      return;
    }
    setIsSavingProfile(true);
    try {
      await updateProfile({ full_name: trimmed });
      setIsEditOpen(false);
    } catch (err) {
      Alert.alert(
        "Update failed",
        err instanceof Error ? err.message : "Could not update profile."
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleConfirmSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out of Alphadex?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: () => {
          signOut().catch((err) => {
            Alert.alert(
              "Error",
              err instanceof Error ? err.message : "Failed to sign out."
            );
          });
        },
      },
    ]);
  };

  const handleAskTutor = (item: ScoredContentItem) => {
    setPendingTutorPrompt(
      `Explain the key concepts from this ${
        item.source === "youtube" ? "video" : "article"
      }: "${item.title}"`
    );
    router.push("/(tabs)/assistant");
  };

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="h-14 flex-row justify-between items-center px-5 border-b border-slate-200/60 bg-[#F9F9FB]/90">
          <View className="flex-row items-center gap-2">
            <View className="w-2 h-2 rounded-full bg-indigo-600" />
            <Text className="text-[#0F172A] text-base font-extrabold tracking-tight">
              Profile
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            <AnimatedPressable
              onPress={() => setIsBellOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Upcoming reminders"
              className="w-8 h-8 rounded-full bg-white border border-slate-200/70 items-center justify-center active:bg-slate-50"
              hitSlop={8}
            >
              <Bell size={14} color="#475569" strokeWidth={1.9} />
            </AnimatedPressable>
            <AnimatedPressable
              onPress={handleOpenEdit}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              className="w-8 h-8 rounded-full bg-white border border-slate-200/70 items-center justify-center active:bg-slate-50"
              hitSlop={8}
            >
              <Settings size={14} color="#475569" strokeWidth={1.9} />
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
              <View className="w-20 h-20 rounded-3xl bg-white border-2 border-white items-center justify-center mb-3 overflow-hidden">
                {profile?.avatar_url ? (
                  <Image
                    source={{ uri: profile.avatar_url }}
                    className="w-full h-full"
                    resizeMode="cover"
                  />
                ) : (
                  <Text className="text-indigo-600 text-2xl font-black">
                    {initials}
                  </Text>
                )}
              </View>
              <Text className="text-xl font-extrabold text-[#0F172A] tracking-tight">
                {displayName}
              </Text>
              <Text className="text-[#64748B] text-xs font-medium mt-0.5">
                {session?.user?.email}
              </Text>

              <View className="mt-3 flex-row items-center gap-1.5 bg-white/90 border border-slate-200/60 px-3 py-1 rounded-full">
                <ShieldCheck size={12} color="#4F46E5" />
                <Text className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
                  {isAdmin ? "Administrator" : "Alphadex Learner"}
                </Text>
              </View>
            </BentoCard>
          </View>

          {/* Real Stats Row */}
          <View className="px-4 mb-5">
            <View className="bg-white rounded-3xl p-4 border border-slate-200/60 flex-row items-center">
              <View className="flex-1 items-center border-r border-slate-100">
                <Text className="text-xl font-extrabold text-[#0F172A]">
                  {savedItemsCount}
                </Text>
                <Text className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mt-0.5">
                  Saved
                </Text>
              </View>
              <View className="flex-1 items-center border-r border-slate-100">
                <Text className="text-xl font-extrabold text-[#0F172A]">
                  {likedItemsCount}
                </Text>
                <Text className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mt-0.5">
                  Liked
                </Text>
              </View>
              <View className="flex-1 items-center">
                <Text className="text-xl font-extrabold text-[#0F172A]">
                  {completedCount}
                </Text>
                <Text className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mt-0.5">
                  Sessions Done
                </Text>
              </View>
            </View>
          </View>

          {/* Learner Hub */}
          <View className="px-4 mb-5">
            <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
              Learner Hub
            </Text>

            <View className="gap-2.5">
              {/* Curated Topics */}
              <Pressable
                onPress={() => router.push("/manage-interests")}
                className="bg-white border border-slate-200/60 rounded-3xl p-4 active:bg-slate-50"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center flex-1 mr-2">
                    <View className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mr-3">
                      <SlidersHorizontal size={18} color="#4F46E5" strokeWidth={2} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-[#0F172A]">
                        Curated Topics & Channels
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

                {topics.length > 0 ? (
                  <View className="flex-row flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-100">
                    {topics.slice(0, 5).map((topic) => (
                      <View
                        key={topic}
                        className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/70"
                      >
                        <Text className="text-[11px] font-semibold text-[#0F172A]">
                          {getTopicDisplayName(topic)}
                        </Text>
                      </View>
                    ))}
                    {topics.length > 5 ? (
                      <View className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100">
                        <Text className="text-[11px] font-bold text-indigo-700">
                          +{topics.length - 5} more
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </Pressable>

              {/* Study Schedule */}
              <Pressable
                onPress={() => router.push("/study-schedule")}
                className="bg-white border border-slate-200/60 rounded-3xl p-4 active:bg-slate-50"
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
                          ? `${upcomingThisWeekCount} session${upcomingThisWeekCount === 1 ? "" : "s"} upcoming this week`
                          : "No sessions planned this week"}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={18} color="#94A3B8" />
                </View>
              </Pressable>

              {/* Cloud Storage */}
              <Pressable
                onPress={() => router.push("/my-storage")}
                className="bg-white border border-slate-200/60 rounded-3xl p-4 active:bg-slate-50"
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

                <View className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                  {storagePercent > 0 ? (
                    <View
                      className="h-full rounded-full bg-[#4F46E5]"
                      style={{ width: `${Math.max(storagePercent, 1.5)}%` }}
                    />
                  ) : null}
                </View>
              </Pressable>
            </View>
          </View>

          {/* Saved Content */}
          <View className="px-4 mb-6">
            <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
              Saved Library ({savedItemsCount})
            </Text>

            {savedItems.length === 0 ? (
              <View className="bg-white border border-slate-200/60 rounded-3xl p-6 items-center justify-center">
                <View className="mb-2">
                  <Bookmark size={22} color="#94A3B8" strokeWidth={1.6} />
                </View>
                <Text className="text-[#64748B] text-xs font-medium">
                  Bookmark items from your feed to find them here.
                </Text>
              </View>
            ) : (
              <View>
                {savedItems.slice(0, 5).map((item) => (
                  <ContentCard
                    key={item.id}
                    item={item}
                    onLike={() => like(item.id, item.liked)}
                    onSave={() => save(item.id, item.saved)}
                    onAskTutor={handleAskTutor}
                  />
                ))}
              </View>
            )}
          </View>

          {/* Sign Out */}
          <View className="px-4">
            <Button
              label="Sign Out"
              onPress={handleConfirmSignOut}
              variant="destructive"
            />
          </View>

          <View className="items-center mt-6 mb-2">
            <Image
              source={require("../../assets/logo.png")}
              style={{ width: 28, height: 28, borderRadius: 7, marginBottom: 6 }}
              resizeMode="cover"
            />
            <Text className="text-[#94A3B8] text-xs font-semibold">
              Alphadex v2
            </Text>
          </View>
        </ScrollView>

        {/* Edit Profile Modal */}
        <Modal
          visible={isEditOpen}
          animationType="slide"
          transparent
          onRequestClose={() => setIsEditOpen(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            className="flex-1 justify-end bg-black/40"
          >
            <View className="bg-white rounded-t-3xl p-6 pb-8 border-t border-slate-200">
              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-lg font-extrabold text-[#0F172A]">
                  Edit Profile
                </Text>
                <Pressable
                  onPress={() => setIsEditOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <X size={16} color="#0F172A" />
                </Pressable>
              </View>

              <Text className="text-xs font-bold text-[#475569] mb-1.5">
                Display Name
              </Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                placeholder="Your full name"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm text-[#0F172A] font-medium mb-5"
              />

              <Button
                label="Save Name"
                onPress={handleSaveProfile}
                isLoading={isSavingProfile}
                variant="primary"
              />
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Upcoming Reminders Modal */}
        <Modal
          visible={isBellOpen}
          animationType="slide"
          transparent
          onRequestClose={() => setIsBellOpen(false)}
        >
          <View className="flex-1 justify-end bg-black/40">
            <View className="bg-white rounded-t-3xl p-6 pb-8 border-t border-slate-200 max-h-[70%]">
              <View className="flex-row items-center justify-between mb-4">
                <Text className="text-lg font-extrabold text-[#0F172A]">
                  Upcoming Sessions
                </Text>
                <Pressable
                  onPress={() => setIsBellOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center"
                >
                  <X size={16} color="#0F172A" />
                </Pressable>
              </View>

              {upcomingSessions.length === 0 ? (
                <Text className="text-xs text-[#64748B] text-center py-6">
                  You're all caught up — no pending study sessions.
                </Text>
              ) : (
                <View className="gap-2.5 mb-5">
                  {upcomingSessions.map((s) => (
                    <View
                      key={s.id}
                      className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5"
                    >
                      <Text className="text-sm font-bold text-[#0F172A]">
                        {s.title}
                      </Text>
                      <Text className="text-[11px] text-[#64748B] mt-0.5">
                        {s.topic} • {s.scheduled_date} • {s.duration_minutes}m
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              <Button
                label="Open Study Schedule"
                variant="secondary"
                onPress={() => {
                  setIsBellOpen(false);
                  router.push("/study-schedule");
                }}
              />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </AuroraBackground>
  );
}
