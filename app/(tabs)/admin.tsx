import React from "react";
import { View, Text, ScrollView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Users, FileText, Heart, Bookmark, Share2, Activity, ShieldCheck, Sparkles } from "lucide-react-native";
import { StatCard } from "../../src/components/layout/StatCard";
import { BentoCard } from "../../src/components/ui/BentoCard";

const TOP_CONTENT = [
  { rank: 1, title: "Linear Algebra in Neural Networks", likes: 821 },
  { rank: 2, title: "Distributed Consensus: Raft vs Paxos", likes: 712 },
  { rank: 3, title: "Quantum Superposition & Qubits", likes: 698 },
];

const RECENT_SIGNUPS = [
  { initials: "JD", email: "john.doe@gmail.com", time: "2 mins ago" },
  { initials: "AS", email: "alice.smith@outlook.com", time: "15 mins ago" },
  { initials: "MW", email: "michael.w@university.edu", time: "1 hour ago" },
];

export default function Admin() {
  return (
    <SafeAreaView className="flex-1 bg-[#F9F9FB]" edges={["top"]}>
      {/* Header */}
      <View className="px-6 py-3.5 flex-row justify-between items-center border-b border-black/[0.04] bg-[#F9F9FB] h-14">
        <View className="flex-row items-center gap-2">
          <View className="w-7 h-7 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
            <ShieldCheck size={16} color="#4F46E5" />
          </View>
          <Text className="text-base font-extrabold text-[#0F172A] tracking-tight">Admin Console</Text>
        </View>
        <View className="flex-row items-center gap-1.5 bg-emerald-50 border border-emerald-200/80 rounded-full px-3 py-1">
          <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <Text className="text-[11px] font-bold text-emerald-700">Cluster Live</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-5 mt-4" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* BENTO ROW 1: 2 wide cards */}
        <View className="flex-row gap-3 mb-3">
          <StatCard
            icon={Users}
            value="3,240"
            label="Total Learners"
            delta="↑ 12.4% this week"
            deltaPositive={true}
          />
          <StatCard
            icon={FileText}
            value="18,420"
            label="Curated Lessons"
            delta="↑ 8.1% this week"
            deltaPositive={true}
          />
        </View>

        {/* BENTO ROW 2: Engagement Bento Tile */}
        <BentoCard variant="lavender" className="p-5 mb-3.5">
          <View className="flex-row justify-between items-center mb-3">
            <View className="flex-row items-center gap-2">
              <Activity size={16} color="#4F46E5" />
              <Text className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
                Feed Engagement Telemetry
              </Text>
            </View>
            <Sparkles size={14} color="#4F46E5" />
          </View>
          <View className="h-28 bg-white/90 rounded-2xl items-center justify-center border border-black/[0.04]">
            <Text className="text-[#0F172A] text-xs font-bold">Real-time Stream Telemetry Active</Text>
            <Text className="text-[10px] text-[#64748B] mt-1">Ingesting YouTube & arXiv webhook dispatches</Text>
          </View>
        </BentoCard>

        {/* BENTO ROW 3: 3 small stat cards */}
        <View className="flex-row gap-2.5 mb-5">
          <StatCard icon={Heart} value="9,821" label="Likes" />
          <StatCard icon={Bookmark} value="4,130" label="Saves" />
          <StatCard icon={Share2} value="892" label="Shares" />
        </View>

        {/* Ranked Top Content */}
        <View className="mb-5">
          <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
            Top Performing Lessons
          </Text>
          <View className="bg-white border border-black/[0.04] rounded-3xl p-4 shadow-xs gap-3">
            {TOP_CONTENT.map((content) => (
              <View
                key={content.rank}
                className="flex-row items-center justify-between pb-3 last:pb-0 border-b border-slate-100 last:border-b-0"
              >
                <View className="flex-row items-center gap-3 flex-1 pr-4">
                  <View className="w-7 h-7 rounded-xl bg-indigo-50 items-center justify-center border border-indigo-100">
                    <Text className="text-indigo-600 font-extrabold text-xs">{content.rank}</Text>
                  </View>
                  <Text className="text-[#0F172A] font-bold text-xs flex-1" numberOfLines={1}>
                    {content.title}
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5 bg-rose-50 px-2 py-0.5 rounded-full">
                  <Heart size={12} color="#E11D48" fill="#E11D48" />
                  <Text className="text-[11px] text-rose-700 font-bold">{content.likes}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Recent Signups */}
        <View className="mb-6">
          <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
            Recent Enrolled Learners
          </Text>
          <View className="bg-white border border-black/[0.04] rounded-3xl p-4 shadow-xs gap-3">
            {RECENT_SIGNUPS.map((signup, i) => (
              <View
                key={i}
                className="flex-row items-center justify-between pb-3 last:pb-0 border-b border-slate-100 last:border-b-0"
              >
                <View className="flex-row items-center gap-3">
                  <View className="w-8 h-8 rounded-2xl bg-indigo-50 items-center justify-center border border-indigo-100">
                    <Text className="text-indigo-700 font-bold text-xs">{signup.initials}</Text>
                  </View>
                  <View>
                    <Text className="text-xs font-bold text-[#0F172A]">{signup.email}</Text>
                    <Text className="text-[10px] text-[#94A3B8] font-medium">{signup.time}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
