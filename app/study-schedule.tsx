import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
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
import { TextField } from "../src/components/ui/TextField";
import { ScreenHeader } from "../src/components/ui/ScreenHeader";
import { StatusState } from "../src/components/ui/StatusState";
import { AuroraBackground } from "../src/components/ui/AuroraBackground";
import { colors } from "../src/theme/colors";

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
              className="min-h-[44px] flex-row items-center gap-1 px-4 py-2 rounded-full bg-ink active:bg-slate-800"
            >
              <Plus size={14} color={colors.ink.white} strokeWidth={2.5} />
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
              tintColor={colors.ink.primary}
            />
          }
        >
          {/* AI Study Plan Generator Card */}
          <View className="bg-card border border-slate-200/60 rounded-3xl p-5 mb-5">
            <View className="flex-row items-center gap-2 mb-1.5">
              <View className="w-8 h-8 rounded-xl bg-indigo-50 items-center justify-center border border-indigo-100">
                <Sparkles size={16} color={colors.brand.indigo} strokeWidth={2} />
              </View>
              <Text className="text-sm font-bold text-ink tracking-tight">
                AI Study Plan Generator
              </Text>
            </View>

            <Text className="text-xs text-ink-secondary mb-3 leading-relaxed">
              Generate structured sessions based on your interests and recent activity.
            </Text>

            <TextInput
              value={planGoal}
              onChangeText={setPlanGoal}
              editable={!isGenerating}
              placeholder="Optional goal (e.g. prepare for ML midterm)..."
              placeholderTextColor={colors.ink.secondary}
              accessibilityLabel="Optional study plan goal"
              maxLength={500}
              className="min-h-[46px] bg-slate-50 border border-slate-200/80 rounded-2xl px-3.5 py-2.5 text-xs text-ink font-medium mb-3"
            />

            <View className="flex-row gap-2 mb-4">
              {([3, 7, 14] as const).map((days) => (
                <Pressable
                  key={days}
                  onPress={() => setPlanDays(days)}
                  disabled={isGenerating}
                  accessibilityRole="button"
                  accessibilityLabel={`Plan for ${days} days`}
                  accessibilityState={{ selected: planDays === days, disabled: isGenerating }}
                  className={`flex-1 min-h-[44px] py-2 rounded-xl items-center justify-center border ${
                    planDays === days
                      ? "bg-ink border-ink"
                      : "bg-slate-50 border-slate-200/70"
                  } ${isGenerating ? "opacity-60" : ""}`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      planDays === days ? "text-white" : "text-slate-700"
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
            <View className="bg-card border border-slate-200/60 rounded-3xl p-4 mb-4">
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs font-bold text-ink">
                  Overall Progress
                </Text>
                <Text className="text-xs font-bold text-emerald-700">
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
            <StatusState
              mode="error"
              compact
              title="Couldn't load schedule"
              message={error}
              actionLabel="Retry"
              onAction={refresh}
            />
          ) : null}

          {/* Filter Pills */}
          <View className="flex-row items-center justify-between mb-3 px-0.5">
            <Text className="text-xs font-extrabold text-ink-secondary uppercase tracking-wider">
              Sessions ({filteredItems.length})
            </Text>
          </View>

          {items.length > 0 ? (
            <View className="flex-row flex-wrap gap-2 mb-4">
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
            <StatusState
              mode="loading"
              compact
              title="Loading your schedule..."
              message="Fetching your upcoming study sessions."
            />
          ) : filteredItems.length === 0 ? (
            <StatusState
              mode="empty"
              compact
              icon={Calendar}
              title={
                items.length === 0
                  ? "No sessions scheduled"
                  : `No ${statusFilter} sessions`
              }
              message={
                items.length === 0
                  ? "Generate an AI plan above or add a manual study session."
                  : "Switch filters to view your other sessions."
              }
              actionLabel={items.length === 0 ? "Add Manual Session" : "Show All Sessions"}
              onAction={() =>
                items.length === 0 ? setIsModalOpen(true) : setStatusFilter("all")
              }
            />
          ) : (
            <View className="gap-5">
              {sortedDates.map((dateKey) => {
                const sessionGroup = groupedByDate[dateKey] || [];
                return (
                  <View key={dateKey}>
                    <View className="flex-row items-center gap-2 mb-2 px-1">
                      <Calendar size={13} color={colors.brand.indigo} strokeWidth={2} />
                      <Text className="text-xs font-extrabold text-ink tracking-tight">
                        {formatDateHeader(dateKey)}
                      </Text>
                      <Text className="text-xs font-bold text-ink-secondary">
                        ({sessionGroup.length})
                      </Text>
                    </View>

                    <View className="gap-2.5">
                      {sessionGroup.map((item) => {
                        const isCompleted = item.completed;
                        return (
                          <View
                            key={item.id}
                            className={`bg-card border rounded-2xl p-4 flex-row items-start justify-between ${
                              isCompleted
                                ? "border-slate-100 opacity-75"
                                : "border-slate-200/60"
                            }`}
                          >
                            <Pressable
                              onPress={() => toggle(item.id)}
                              accessibilityRole="checkbox"
                              accessibilityLabel={
                                isCompleted
                                  ? `Mark ${item.title} as not done`
                                  : `Mark ${item.title} as done`
                              }
                              accessibilityState={{ checked: isCompleted }}
                              className="w-10 h-10 -ml-2 -mt-2 mr-1 items-center justify-center"
                              hitSlop={4}
                            >
                              {isCompleted ? (
                                <CheckCircle2 size={22} color="#059669" strokeWidth={2} />
                              ) : (
                                <Circle size={22} color={colors.ink.secondary} strokeWidth={1.8} />
                              )}
                            </Pressable>

                            <View className="flex-1 mr-2">
                              <Text
                                className={`text-sm font-bold tracking-tight ${
                                  isCompleted
                                    ? "line-through text-ink-secondary"
                                    : "text-ink"
                                }`}
                              >
                                {item.title}
                              </Text>

                              <View className="flex-row items-center flex-wrap gap-2 mt-2">
                                <View className="px-2.5 py-0.5 rounded-full bg-slate-50 border border-slate-200/70">
                                  <Text className="text-[11px] font-bold text-ink">
                                    {item.topic}
                                  </Text>
                                </View>

                                <View className="flex-row items-center gap-1">
                                  <Clock size={11} color={colors.ink.secondary} />
                                  <Text className="text-[11px] font-semibold text-ink-secondary">
                                    {item.duration_minutes}m
                                  </Text>
                                </View>

                                {item.source === "ai" ? (
                                  <View className="flex-row items-center gap-1 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                                    <Bot size={11} color={colors.brand.indigo} />
                                    <Text className="text-[11px] font-bold text-indigo-700">
                                      AI Plan
                                    </Text>
                                  </View>
                                ) : (
                                  <View className="flex-row items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                                    <User size={11} color={colors.ink.secondary} />
                                    <Text className="text-[11px] font-bold text-ink-secondary">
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
                              className="w-10 h-10 -mr-1 -mt-1 rounded-xl bg-slate-50 border border-slate-200/60 items-center justify-center active:bg-rose-50"
                              hitSlop={4}
                            >
                              <Trash2 size={15} color={colors.ink.secondary} strokeWidth={1.8} />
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
            <View className="bg-card border-t border-slate-200 rounded-t-3xl p-6 pb-8 max-h-[85%]">
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View className="flex-row items-center justify-between mb-4">
                  <Text className="text-lg font-extrabold text-ink tracking-tight">
                    Add Study Session
                  </Text>
                  <Pressable
                    onPress={() => setIsModalOpen(false)}
                    disabled={isSaving}
                    accessibilityRole="button"
                    accessibilityLabel="Close add session modal"
                    className="w-11 h-11 rounded-full bg-slate-100 items-center justify-center active:bg-slate-200"
                  >
                    <X size={18} color={colors.ink.primary} />
                  </Pressable>
                </View>

                <TextField
                  label="Session Title"
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. Graph Algorithms & Shortest Path"
                  editable={!isSaving}
                />

                <TextField
                  label="Topic"
                  value={topic}
                  onChangeText={setTopic}
                  placeholder="e.g. Computer Science"
                  editable={!isSaving}
                />

                <TextField
                  label="Date (YYYY-MM-DD)"
                  value={scheduledDate}
                  onChangeText={setScheduledDate}
                  placeholder="YYYY-MM-DD"
                  editable={!isSaving}
                />

                <Text className="text-xs text-slate-700 mb-2 font-semibold">
                  Duration (20–90 minutes)
                </Text>
                <View className="flex-row gap-2 mb-5">
                  {["25", "45", "60", "90"].map((mins) => (
                    <Pressable
                      key={mins}
                      onPress={() => setDurationMinutes(mins)}
                      disabled={isSaving}
                      accessibilityRole="button"
                      accessibilityLabel={`${mins} minutes`}
                      accessibilityState={{ selected: durationMinutes === mins, disabled: isSaving }}
                      className={`flex-1 min-h-[44px] py-2.5 rounded-2xl items-center justify-center border ${
                        durationMinutes === mins
                          ? "bg-ink border-ink"
                          : "bg-slate-50 border-slate-200/80"
                      }`}
                    >
                      <Text
                        className={`text-xs font-bold ${
                          durationMinutes === mins ? "text-white" : "text-slate-700"
                        }`}
                      >
                        {mins}m
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Button
                  label={isSaving ? "Saving..." : "Save Session"}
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
