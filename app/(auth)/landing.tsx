import React from "react";
import { View, Text, Image, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import {
  Sparkles,
  CalendarDays,
  MessageCircle,
  Compass,
  ArrowRight,
  HardDrive,
} from "lucide-react-native";
import { Button } from "../../src/components/ui/Button";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { colors } from "../../src/theme/colors";

export default function Landing() {
  const router = useRouter();

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingTop: 16,
            paddingBottom: 20,
            justifyContent: "space-between",
          }}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Brand Pills */}
          <View className="flex-row items-center justify-between pt-2">
            <View className="flex-row items-center bg-card/90 border border-slate-200/60 px-3.5 py-1.5 rounded-full">
              <Compass size={13} color={colors.brand.indigo} strokeWidth={2.2} />
              <Text className="ml-1.5 text-xs font-bold text-ink">
                Curated Feed
              </Text>
            </View>

            <View className="flex-row items-center bg-card/90 border border-slate-200/60 px-3.5 py-1.5 rounded-full">
              <Sparkles size={13} color={colors.brand.indigo} strokeWidth={2.2} />
              <Text className="ml-1.5 text-xs font-bold text-ink">
                AI Tutor
              </Text>
            </View>
          </View>

          {/* Hero Bento Showcase */}
          <View className="items-center my-auto py-4">
            <View className="relative bg-card rounded-3xl border border-slate-200/60 p-4 mb-5 items-center overflow-hidden">
              <LinearGradient
                colors={["rgba(237, 233, 254, 0.45)", "rgba(255, 237, 213, 0.35)"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                }}
              />
              <Image
                source={require("../../assets/logo.png")}
                style={{ width: 84, height: 84, borderRadius: 20 }}
                resizeMode="cover"
                accessibilityLabel="Alphadex logo"
              />
            </View>

            <Text className="text-3xl font-extrabold text-ink tracking-tight text-center">
              Alphadex
            </Text>
            <Text className="text-sm font-medium text-ink-secondary text-center mt-1.5 max-w-[270px] leading-5">
              One calm workspace for curated videos, papers, AI tutoring, and study plans.
            </Text>

            {/* Real Feature Bento Preview Grid */}
            <View className="w-full max-w-[340px] gap-2.5 mt-7">
              <View className="flex-row gap-2.5">
                <BentoCard variant="lavender" className="flex-1 p-3.5">
                  <View className="w-7 h-7 rounded-xl bg-card items-center justify-center mb-2 border border-indigo-100/70">
                    <Sparkles size={14} color={colors.brand.indigo} strokeWidth={2} />
                  </View>
                  <Text className="text-xs font-extrabold text-ink">
                    AI Study Guide
                  </Text>
                  <Text className="text-[11px] text-ink-secondary mt-0.5 leading-4">
                    Context-aware answers & summaries
                  </Text>
                </BentoCard>

                <BentoCard variant="mint" className="flex-1 p-3.5">
                  <View className="w-7 h-7 rounded-xl bg-card items-center justify-center mb-2 border border-emerald-100/70">
                    <CalendarDays size={14} color="#059669" strokeWidth={2} />
                  </View>
                  <Text className="text-xs font-extrabold text-ink">
                    Study Planner
                  </Text>
                  <Text className="text-[11px] text-ink-secondary mt-0.5 leading-4">
                    AI-crafted 3 to 14-day study plans
                  </Text>
                </BentoCard>
              </View>

              <View className="flex-row gap-2.5">
                <BentoCard variant="rose" className="flex-1 p-3.5">
                  <View className="w-7 h-7 rounded-xl bg-card items-center justify-center mb-2 border border-rose-100/70">
                    <MessageCircle size={14} color="#E11D48" strokeWidth={2} />
                  </View>
                  <Text className="text-xs font-extrabold text-ink">
                    Community Chat
                  </Text>
                  <Text className="text-[11px] text-ink-secondary mt-0.5 leading-4">
                    Moderated peer notes & discussions
                  </Text>
                </BentoCard>

                <BentoCard variant="peach" className="flex-1 p-3.5">
                  <View className="w-7 h-7 rounded-xl bg-card items-center justify-center mb-2 border border-amber-100/70">
                    <HardDrive size={14} color="#D97706" strokeWidth={2} />
                  </View>
                  <Text className="text-xs font-extrabold text-ink">
                    Cloud Vault
                  </Text>
                  <Text className="text-[11px] text-ink-secondary mt-0.5 leading-4">
                    Store PDFs, notes & study files
                  </Text>
                </BentoCard>
              </View>
            </View>
          </View>

          {/* Bottom Action Card */}
          <View className="bg-card rounded-3xl p-6 border border-slate-200/60 mt-4">
            <Text className="text-lg font-extrabold text-ink text-center mb-1">
              Build Focus. Learn Faster.
            </Text>
            <Text className="text-xs text-ink-secondary text-center mb-5 leading-relaxed">
              Sign in or create your learner profile to personalize your stream.
            </Text>

            <View className="w-full gap-3">
              <Button
                label="Get Started"
                onPress={() => router.push("/(auth)/register")}
                variant="primary"
                icon={<ArrowRight size={16} color={colors.ink.white} strokeWidth={2.2} />}
              />
              <Button
                label="I already have an account"
                onPress={() => router.push("/(auth)/login")}
                variant="secondary"
              />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </AuroraBackground>
  );
}
