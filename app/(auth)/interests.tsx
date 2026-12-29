import React, { useState } from "react";
import { View, Text, ScrollView, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Compass, Check, ArrowRight } from "lucide-react-native";
import { Chip } from "../../src/components/ui/Chip";
import { Button } from "../../src/components/ui/Button";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { setUserInterests } from "../../src/features/interests/api";
import { STUDY_TOPICS } from "../../src/features/interests/topics";
import { useAuth } from "../../src/features/auth/hooks";
import { useFeedStore } from "../../src/features/feed/store";
import { colors } from "../../src/theme/colors";

export default function Interests() {
  const router = useRouter();
  const { setOnboardingRequired } = useAuth();
  const setNeedsRefresh = useFeedStore((s) => s.setNeedsRefresh);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleContinue = async () => {
    setIsSaving(true);
    try {
      await setUserInterests(selectedIds);
      setNeedsRefresh(true);
      setOnboardingRequired(false);
      router.replace("/(tabs)/feed");
    } catch (err: any) {
      Alert.alert("Error", err?.message || "Failed to save your interests.");
    } finally {
      setIsSaving(false);
    }
  };

  const isContinueDisabled = selectedIds.length < 3;
  const progressPercent = Math.min(100, Math.round((selectedIds.length / 3) * 100));

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        {/* Progress Bar Header */}
        <View className="px-6 pt-4 pb-3">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-1.5 bg-card border border-slate-200/60 px-3 py-1 rounded-full">
              <Compass size={12} color={colors.brand.indigo} />
              <Text className="text-xs font-bold text-ink">
                Step 2 of 2
              </Text>
            </View>
            <Text className="text-xs font-semibold text-ink-secondary">
              {selectedIds.length} / 3 minimum
            </Text>
          </View>

          <View className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
            <LinearGradient
              colors={[colors.brand.indigo, "#06B6D4"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ width: `${progressPercent}%`, height: "100%" }}
            />
          </View>
        </View>

        <ScrollView
          className="flex-1 px-6 mt-3"
          contentContainerStyle={{ paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-extrabold text-ink tracking-tight mb-1">
            Curate Your Feed
          </Text>
          <Text className="text-xs text-ink-secondary mb-5 leading-relaxed">
            Select 3 or more topics to personalize your videos, articles, and AI study suggestions.
          </Text>

          <View className="flex-row flex-wrap gap-2.5 mb-6">
            {STUDY_TOPICS.map((topic) => (
              <Chip
                key={topic.id}
                label={topic.name}
                isActive={selectedIds.includes(topic.id)}
                icon={topic.icon}
                onPress={() => toggleSelect(topic.id)}
              />
            ))}
          </View>
        </ScrollView>

        {/* Sticky Bottom Action Container */}
        <View className="px-6 py-4 bg-card rounded-t-3xl border-t border-slate-200/60">
          <View className="flex-row items-center justify-between mb-3.5">
            <Text className="text-xs font-medium text-ink-secondary">
              Selected topics
            </Text>
            <View className="flex-row items-center gap-1.5">
              {selectedIds.length >= 3 ? (
                <View className="w-4 h-4 rounded-full bg-emerald-100 items-center justify-center">
                  <Check size={11} color="#059669" strokeWidth={2.5} />
                </View>
              ) : null}
              <Text
                className={`text-xs font-bold ${
                  selectedIds.length >= 3 ? "text-emerald-700" : "text-brand-indigo"
                }`}
              >
                {selectedIds.length} of 3 minimum
              </Text>
            </View>
          </View>

          <Button
            label={
              selectedIds.length >= 3
                ? "Complete & Open Feed"
                : "Select at least 3 topics"
            }
            onPress={handleContinue}
            isLoading={isSaving}
            disabled={isContinueDisabled}
            variant="primary"
            icon={<ArrowRight size={16} color={colors.ink.white} strokeWidth={2.2} />}
          />
        </View>
      </SafeAreaView>
    </AuroraBackground>
  );
}
