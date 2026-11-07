import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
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
import { useSchedule } from "../src/features/schedule/hooks";
import { Button } from "../src/components/ui/Button";

function formatDateHeader(dateString: string): string {
  if (!dateString || dateString === "Undated") return "Undated Sessions";
  const [year, month, day] = dateString.split("-").map(Number);
  if (!year || !month || !day) return dateString;

  const targetDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const targetTime = targetDate.getTime();
  if (targetTime === today.getTime()) {
    return `Today • ${targetDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  }
  if (targetTime === tomorrow.getTime()) {
    return `Tomorrow • ${targetDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  }

  return targetDate.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function getTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function StudySchedule() {
  const router = useRouter();
  const {
    items,
    groupedByDate,
    sortedDates,
    isLoading,
    isGenerating,
    error,
    add,
    toggle,
    remove,
    generateAIPlan,
  } = useSchedule();

  // Modal form state for adding a manual session
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [scheduledDate, setScheduledDate] = useState(getTodayString());
  const [durationMinutes, setDurationMinutes] = useState("45");
  const [isSaving, setIsSaving] = useState(false);

  const handleGeneratePlan = async () => {
    try {
      await generateAIPlan(7);
      Alert.alert(
        "Study Plan Generated!",
        "Gemini proposed customized study sessions for the next 7 days based on your interests."
      );
    } catch (err: any) {
      Alert.alert("Plan Generation", err?.message || "Couldn't generate a plan, try again.");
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

    const duration = parseInt(durationMinutes, 10) || 30;
    setIsSaving(true);
    try {
      await add(title.trim(), topic.trim(), scheduledDate.trim(), duration);
      setTitle("");
      setTopic("");
      setScheduledDate(getTodayString());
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
    <SafeAreaView className="flex-1 bg-[#F9F9FB]" edges={["top", "bottom"]}>
      {/* Header */}
      <View className="px-5 py-3.5 flex-row items-center justify-between border-b border-black/[0.04] bg-[#F9F9FB]">
        <View className="flex-row items-center">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 bg-white border border-black/[0.04] rounded-2xl items-center justify-center mr-3 active:bg-slate-50 shadow-xs"
          >
            <ArrowLeft size={18} color="#0F172A" strokeWidth={2} />
          </Pressable>
          <View>
            <Text className="text-lg font-extrabold text-[#0F172A] tracking-tight">Study Schedule</Text>
            <Text className="text-[11px] text-[#64748B] font-medium">
              Adaptive Curriculum & Sessions
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => setIsModalOpen(true)}
          className="flex-row items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0F172A] active:bg-slate-800 shadow-xs"
        >
          <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
          <Text className="text-xs font-bold text-white">Add</Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 40, paddingTop: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {/* AI Plan Generation Bento Tile */}
        <View className="bg-white border border-black/[0.04] rounded-3xl p-5 mb-5 shadow-xs">
          <View className="flex-row items-center gap-2 mb-1.5">
            <View className="w-8 h-8 rounded-xl bg-indigo-50 items-center justify-center border border-indigo-100">
              <Sparkles size={16} color="#4F46E5" strokeWidth={2} />
            </View>
            <Text className="text-sm font-bold text-[#0F172A] tracking-tight">
              AI Study Plan Assistant
            </Text>
          </View>

          <Text className="text-xs text-[#64748B] mb-4 leading-relaxed">
            Generate an intelligent 7-day study curriculum synthesized from your saved topics and recent activity.
          </Text>

          <Button
            label={isGenerating ? "Generating 7-Day Plan..." : "Generate AI Study Plan (7 Days)"}
            onPress={handleGeneratePlan}
            isLoading={isGenerating}
            variant="primary"
          />
        </View>

        {error && (
          <View className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 mb-5">
            <Text className="text-xs text-rose-700 font-medium">{error}</Text>
          </View>
        )}

        {/* Sessions List Header */}
        <View className="flex-row items-center justify-between mb-3 px-1">
          <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider">
            Upcoming Sessions ({items.length})
          </Text>
        </View>

        {isLoading ? (
          <View className="py-12 items-center justify-center">
            <ActivityIndicator size="large" color="#0F172A" />
            <Text className="text-xs text-[#64748B] mt-3 font-medium">Loading your curriculum...</Text>
          </View>
        ) : items.length === 0 ? (
          <View className="bg-white border border-dashed border-slate-200 rounded-3xl p-8 items-center justify-center my-2">
            <View className="w-12 h-12 rounded-2xl bg-indigo-50 items-center justify-center mb-3 shadow-xs">
              <Calendar size={24} color="#4F46E5" strokeWidth={1.8} />
            </View>
            <Text className="text-sm font-bold text-[#0F172A] mb-1">No sessions scheduled</Text>
            <Text className="text-xs text-[#64748B] text-center leading-relaxed mb-4">
              Tap "Generate AI Study Plan" above to create a personalized schedule or manually add your own study sessions.
            </Text>
            <Button
              label="Add Manual Session"
              onPress={() => setIsModalOpen(true)}
              variant="secondary"
            />
          </View>
        ) : (
          /* Grouped by Date */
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
                          className={`bg-white border rounded-2xl p-4 flex-row items-start justify-between shadow-xs ${
                            isCompleted
                              ? "border-slate-100 opacity-60"
                              : "border-black/[0.04]"
                          }`}
                        >
                          {/* Checkbox Toggle */}
                          <Pressable
                            onPress={() => toggle(item.id)}
                            className="mr-3 mt-0.5"
                            hitSlop={8}
                          >
                            {isCompleted ? (
                              <CheckCircle2 size={20} color="#10B981" strokeWidth={2} />
                            ) : (
                              <Circle size={20} color="#94A3B8" strokeWidth={1.8} />
                            )}
                          </Pressable>

                          {/* Content */}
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
                              {/* Topic Badge */}
                              <View className="px-2.5 py-0.5 rounded-full bg-slate-50 border border-slate-200/70">
                                <Text className="text-[10px] font-bold text-[#0F172A]">
                                  {item.topic}
                                </Text>
                              </View>

                              {/* Duration */}
                              <View className="flex-row items-center gap-1">
                                <Clock size={11} color="#64748B" />
                                <Text className="text-[10px] font-semibold text-[#64748B]">
                                  {item.duration_minutes}m
                                </Text>
                              </View>

                              {/* Source Badge */}
                              <View className="flex-row items-center gap-1">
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
                          </View>

                          {/* Delete Action */}
                          <Pressable
                            onPress={() => handleDeleteSession(item.id, item.title)}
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

      {/* Add Session Modal Form */}
      <Modal
        visible={isModalOpen}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsModalOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View className="bg-white border-t border-black/[0.06] rounded-t-3xl p-6 pb-8 shadow-lg">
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

            {/* Title Input */}
            <Text className="text-xs text-[#475569] mb-1.5 font-bold">Session Title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Graph Algorithms & Shortest Path"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-black/[0.06] rounded-2xl px-4 py-3 text-sm text-[#0F172A] mb-3.5 font-medium"
            />

            {/* Topic Input */}
            <Text className="text-xs text-[#475569] mb-1.5 font-bold">Topic</Text>
            <TextInput
              value={topic}
              onChangeText={setTopic}
              placeholder="e.g. Computer Science"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-black/[0.06] rounded-2xl px-4 py-3 text-sm text-[#0F172A] mb-3.5 font-medium"
            />

            {/* Date Input */}
            <Text className="text-xs text-[#475569] mb-1.5 font-bold">Date (YYYY-MM-DD)</Text>
            <TextInput
              value={scheduledDate}
              onChangeText={setScheduledDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              className="bg-slate-50 border border-black/[0.06] rounded-2xl px-4 py-3 text-sm text-[#0F172A] mb-4 font-medium"
            />

            {/* Duration Quick Selector */}
            <Text className="text-xs text-[#475569] mb-2 font-bold">
              Duration (minutes)
            </Text>
            <View className="flex-row gap-2 mb-5">
              {["25", "45", "60", "90"].map((mins) => (
                <Pressable
                  key={mins}
                  onPress={() => setDurationMinutes(mins)}
                  className={`flex-1 py-2.5 rounded-2xl items-center border ${
                    durationMinutes === mins
                      ? "bg-[#0F172A] border-[#0F172A]"
                      : "bg-slate-50 border-black/[0.06]"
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
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
