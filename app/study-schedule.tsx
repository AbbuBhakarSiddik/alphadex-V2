import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Sparkles,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  Circle,
  Trash2,
  Bot,
  User,
  X,
} from "lucide-react-native";
import {
  useSchedule,
  parseLocalDate,
  formatLocalDateKey,
} from "../src/features/schedule/hooks";
import { Button } from "../src/components/ui/Button";
import { Chip } from "../src/components/ui/Chip";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import { AuroraBackground } from "../src/components/ui/AuroraBackground";

function formatDateHeader(dateString: string): string {
  const targetDate = parseLocalDate(dateString);
  if (!targetDate) return dateString || "Undated Sessions";

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  if (targetDate.getTime() === today.getTime()) {
    return `Today • ${targetDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })}`;
  }
  if (targetDate.getTime() === tomorrow.getTime()) {
    return `Tomorrow • ${targetDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })}`;
  }

  return targetDate.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

type StatusFilter = "all" | "upcoming" | "completed";

export default function StudySchedule() {
  const router = useRouter();
  const {
    items,
    completedCount,
    isLoading,
    isGenerating,
    error,
    add,
    toggle,
    remove,
    generateAIPlan,
    refresh,
  } = useSchedule();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [planDays, setPlanDays] = useState<3 | 7 | 14>(7);
  const [planGoal, setPlanGoal] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Manual session modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [scheduledDate, setScheduledDate] = useState(() =>
    formatLocalDateKey(new Date())
  );
  const [durationMinutes, setDurationMinutes] = useState("45");
  const [isSaving, setIsSaving] = useState(false);

  const filteredItems = useMemo(() => {
    if (statusFilter === "upcoming") return items.filter((i) => !i.completed);
    if (statusFilter === "completed") return items.filter((i) => i.completed);
    return items;
  }, [items, statusFilter]);

  const groupedByDate = useMemo(() => {
    const map: Record<string, typeof items> = {};
    for (const item of filteredItems) {
      const key = item.scheduled_date || "Undated";
      if (!map[key]) map[key] = [];
      map[key].push(item);
    }
    return map;
  }, [filteredItems]);

  const sortedDates = useMemo(
    () => Object.keys(groupedByDate).sort(),
    [groupedByDate]
  );

  const completionPct =
    items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleGeneratePlan = async () => {
    try {
      await generateAIPlan(planDays, planGoal.trim() || undefined);
      setPlanGoal("");
      Alert.alert(
        "Study Plan Ready",
        `Added a personalized ${planDays}-day study plan based on your topics and activity.`
      );
    } catch (err: any) {
      Alert.alert(
        "Plan Generation Failed",
        err?.message || "Couldn't generate a plan, please try again."
      );
    }
  };

  const handleAddSession = async () => {
    if (!title.trim()) {
      Alert.alert("Required", "Please enter a session title.");
      return;
    }
    if (!topic.trim()) {
      Alert.alert("Required", "Please enter a topic.");
      return;
    }
    if (!parseLocalDate(scheduledDate.trim())) {
      Alert.alert("Invalid Date", "Please use YYYY-MM-DD format (e.g. 2026-12-22).");
      return;
    }

    const parsedDuration = parseInt(durationMinutes, 10);
    if (!Number.isFinite(parsedDuration) || parsedDuration < 20 || parsedDuration > 90) {
      Alert.alert("Invalid Duration", "Session duration must be between 20 and 90 minutes.");
      return;
    }

    setIsSaving(true);
    try {
      await add(title.trim(), topic.trim(), scheduledDate.trim(), parsedDuration);
      setTitle("");
      setTopic("");
      setScheduledDate(formatLocalDateKey(new Date()));
      setDurationMinutes("45");
      setIsModalOpen(false);
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to save session.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSession = (id: string, sessionTitle: string) => {
    Alert.alert("Delete Session", `Delete "${sessionTitle}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await remove(id);
          } catch (err: any) {
            Alert.alert("Error", err?.message || "Failed to delete session.");
          }
        },
      },
    ]);
  };

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScreenHeader
          title="Study Schedule"
          subtitle="Adaptive Curriculum & Sessions"
          onBack={() => router.back()}
          right={
            <Pressable
              onPress={() => setIsModalOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add manual session"
              className="flex-row items-center gap-1 px-3.5 py-2 rounded-full bg-[#0F172A] active:bg-slate-800"
            >
              <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
              <Text className="text-xs font-bold text-white">Add</Text>
            </Pressable>
          }
        />

        <ScrollView
          className="flex-1 px-5"
          contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor="#0F172A"
            />
          }
        >
          {/* AI Study Plan Generator Card */}
          <View className="bg-white border border-slate-200/60 rounded-3xl p-5 mb-5">
            <View className="flex-row items-center gap-2 mb-1.5">
              <View className="w-8 h-8 rounded-xl bg-indigo-50 items-center justify-center border border-indigo-100">
                <Sparkles size={16} color="#4F46E5" strokeWidth={2} />
              </View>
              <Text className="text-sm font-bold text-[#0F172A] tracking-tight">
                AI Study Plan Generator
              </Text>
            </View>

            <Text className="text-xs text-[#64748B] mb-3 leading-relaxed">
              Generate structured sessions based on your interests and recent activity.
            </Text>

            <TextInput
              value={planGoal}
              onChangeText={setPlanGoal}
              placeholder="Optional goal (e.g. prepare for ML midterm)..."
              placeholderTextColor="#94A3B8"
              maxLength={500}
              className="bg-slate-50 border border-slate-200/80 rounded-2xl px-3.5 py-2.5 text-xs text-[#0F172A] font-medium mb-3"
            />

            <View className="flex-row gap-2 mb-4">
              {([3, 7, 14] as const).map((days) => (
                <Pressable
                  key={days}
                  onPress={() => setPlanDays(days)}
                  className={`flex-1 py-2 rounded-xl items-center border ${
                    planDays === days
                      ? "bg-[#0F172A] border-[#0F172A]"
                      : "bg-slate-50 border-slate-200/70"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      planDays === days ? "text-white" : "text-[#475569]"
                    }`}
                  >
                    {days} Days
                  </Text>
                </Pressable>
              ))}
            </View>

            <Button
              label={
                isGenerating
                  ? `Generating ${planDays}-Day Plan...`
                  : `Generate ${planDays}-Day AI Plan`
              }
              onPress={handleGeneratePlan}
              isLoading={isGenerating}
              variant="primary"
            />
          </View>

          {/* Progress Summary */}
          {items.length > 0 ? (
            <View className="bg-white border border-slate-200/60 rounded-3xl p-4 mb-4">
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs font-bold text-[#0F172A]">
                  Overall Progress
                </Text>
                <Text className="text-xs font-bold text-emerald-600">
                  {completedCount} of {items.length} ({completionPct}%)
                </Text>
              </View>
              <View className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <View
                  className="h-full bg-emerald-500 rounded-full"
                  style={{ width: `${completionPct}%` }}
                />
              </View>
            </View>
          ) : null}

          {error ? (
            <View className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 mb-4">
              <Text className="text-xs text-rose-700 font-medium">{error}</Text>
            </View>
          ) : null}

          {/* Filter Pills */}
          <View className="flex-row items-center justify-between mb-3 px-0.5">
            <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider">
              Sessions ({filteredItems.length})
            </Text>
          </View>

          {items.length > 0 ? (
            <View className="flex-row gap-2 mb-4">
              {(["all", "upcoming", "completed"] as StatusFilter[]).map((f) => (
                <Chip
                  key={f}
                  compact
                  label={
                    f === "all"
                      ? "All"
                      : f === "upcoming"
                      ? "Upcoming"
                      : "Completed"
                  }
                  isActive={statusFilter === f}
                  onPress={() => setStatusFilter(f)}
                />
              ))}
            </View>
          ) : null}

          {isLoading ? (
            <View className="py-12 items-center justify-center">
              <ActivityIndicator size="large" color="#4F46E5" />
              <Text className="text-xs text-[#64748B] mt-3 font-medium">
                Loading your schedule...
              </Text>
            </View>
          ) : filteredItems.length === 0 ? (
            <View className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 items-center justify-center my-2">
              <View className="w-12 h-12 rounded-2xl bg-indigo-50 items-center justify-center mb-3">
                <Calendar size={24} color="#4F46E5" strokeWidth={1.8} />
              </View>
              <Text className="text-sm font-bold text-[#0F172A] mb-1">
                {items.length === 0
                  ? "No sessions scheduled"
                  : `No ${statusFilter} sessions`}
              </Text>
              <Text className="text-xs text-[#64748B] text-center leading-relaxed mb-4">
                {items.length === 0
                  ? "Generate an AI plan above or add a manual study session."
                  : "Switch filters to view your other sessions."}
              </Text>
              {items.length === 0 ? (
                <View className="w-48">
                  <Button
                    label="Add Manual Session"
                    onPress={() => setIsModalOpen(true)}
                    variant="secondary"
                    size="sm"
                  />
                </View>
              ) : null}
            </View>
          ) : (
            <View className="gap-5">
              {sortedDates.map((dateKey) => {
                const sessionGroup = groupedByDate[dateKey] || [];
                return (
                  <View key={dateKey}>
                    <View className="flex-row items-center gap-2 mb-2 px-1">
                      <Calendar size={13} color="#4F46E5" strokeWidth={2} />
                      <Text className="text-xs font-extrabold text-[#0F172A] tracking-tight">
                        {formatDateHeader(dateKey)}
                      </Text>
                      <Text className="text-[10px] font-bold text-[#64748B]">
                        ({sessionGroup.length})
                      </Text>
                    </View>

                    <View className="gap-2.5">
                      {sessionGroup.map((item) => {
                        const isCompleted = item.completed;
                        return (
                          <View
                            key={item.id}
                            className={`bg-white border rounded-2xl p-4 flex-row items-start justify-between ${
                              isCompleted
                                ? "border-slate-100 opacity-65"
                                : "border-slate-200/60"
                            }`}
                          >
                            <Pressable
                              onPress={() => toggle(item.id)}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: isCompleted }}
                              className="mr-3 mt-0.5"
                              hitSlop={8}
                            >
                              {isCompleted ? (
                                <CheckCircle2 size={21} color="#10B981" strokeWidth={2} />
                              ) : (
                                <Circle size={21} color="#94A3B8" strokeWidth={1.8} />
                              )}
                            </Pressable>

                            <View className="flex-1 mr-2">
                              <Text
                                className={`text-sm font-bold tracking-tight ${
                                  isCompleted
                                    ? "line-through text-[#94A3B8]"
                                    : "text-[#0F172A]"
                                }`}
                              >
                                {item.title}
                              </Text>

                              <View className="flex-row items-center flex-wrap gap-2 mt-2">
                                <View className="px-2.5 py-0.5 rounded-full bg-slate-50 border border-slate-200/70">
                                  <Text className="text-[10px] font-bold text-[#0F172A]">
                                    {item.topic}
                                  </Text>
                                </View>

                                <View className="flex-row items-center gap-1">
                                  <Clock size={11} color="#64748B" />
                                  <Text className="text-[10px] font-semibold text-[#64748B]">
                                    {item.duration_minutes}m
                                  </Text>
                                </View>

                                {item.source === "ai" ? (
                                  <View className="flex-row items-center gap-1 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                                    <Bot size={11} color="#4F46E5" />
                                    <Text className="text-[10px] font-bold text-indigo-700">
                                      AI Plan
                                    </Text>
                                  </View>
                                ) : (
                                  <View className="flex-row items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                                    <User size={11} color="#64748B" />
                                    <Text className="text-[10px] font-bold text-[#64748B]">
                                      Manual
                                    </Text>
                                  </View>
                                )}
                              </View>
                            </View>

                            <Pressable
                              onPress={() => handleDeleteSession(item.id, item.title)}
                              accessibilityRole="button"
                              accessibilityLabel={`Delete ${item.title}`}
                              className="p-1.5 rounded-xl bg-slate-50 border border-slate-100 active:bg-rose-50"
                              hitSlop={8}
                            >
                              <Trash2 size={14} color="#64748B" strokeWidth={1.8} />
                            </Pressable>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Add Session Modal */}
        <Modal
          visible={isModalOpen}
          animationType="slide"
          transparent
          onRequestClose={() => setIsModalOpen(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            className="flex-1 justify-end bg-black/40"
          >
            <View className="bg-white border-t border-slate-200 rounded-t-3xl p-6 pb-8 max-h-[85%]">
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View className="flex-row items-center justify-between mb-4">
                  <Text className="text-lg font-extrabold text-[#0F172A] tracking-tight">
                    Add Study Session
                  </Text>
                  <Pressable
                    onPress={() => setIsModalOpen(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
                  >
                    <X size={16} color="#0F172A" />
                  </Pressable>
                </View>

                <Text className="text-xs text-[#475569] mb-1.5 font-bold">
                  Session Title
                </Text>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. Graph Algorithms & Shortest Path"
                  placeholderTextColor="#94A3B8"
                  className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm text-[#0F172A] mb-3.5 font-medium"
                />

                <Text className="text-xs text-[#475569] mb-1.5 font-bold">
                  Topic
                </Text>
                <TextInput
                  value={topic}
                  onChangeText={setTopic}
                  placeholder="e.g. Computer Science"
                  placeholderTextColor="#94A3B8"
                  className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm text-[#0F172A] mb-3.5 font-medium"
                />

                <Text className="text-xs text-[#475569] mb-1.5 font-bold">
                  Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={scheduledDate}
                  onChangeText={setScheduledDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#94A3B8"
                  className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 text-sm text-[#0F172A] mb-4 font-medium"
                />

                <Text className="text-xs text-[#475569] mb-2 font-bold">
                  Duration (20–90 minutes)
                </Text>
                <View className="flex-row gap-2 mb-5">
                  {["25", "45", "60", "90"].map((mins) => (
                    <Pressable
                      key={mins}
                      onPress={() => setDurationMinutes(mins)}
                      className={`flex-1 py-2.5 rounded-2xl items-center border ${
                        durationMinutes === mins
                          ? "bg-[#0F172A] border-[#0F172A]"
                          : "bg-slate-50 border-slate-200/80"
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          durationMinutes === mins ? "text-white" : "text-[#475569]"
                        }`}
                      >
                        {mins}m
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Button
                  label={isSaving ? "Adding..." : "Save Session"}
                  onPress={handleAddSession}
                  isLoading={isSaving}
                  variant="primary"
                />
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </AuroraBackground>
  );
}
