import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Users,
  FileText,
  Heart,
  Bookmark,
  MessageCircle,
  HardDrive,
  ShieldCheck,
  ShieldAlert,
  Activity,
} from "lucide-react-native";
import { StatCard } from "../../src/components/layout/StatCard";
import { BentoCard } from "../../src/components/ui/BentoCard";
import { AuroraBackground } from "../../src/components/ui/AuroraBackground";
import { Button } from "../../src/components/ui/Button";
import { useAuth } from "../../src/features/auth/hooks";
import { fetchAdminMetrics, type AdminMetrics } from "../../src/features/admin/api";

function formatStat(val: number | null): string {
  return val === null ? "—" : val.toLocaleString();
}

export default function Admin() {
  const { isAdmin } = useAuth();
  const insets = useSafeAreaInsets();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async (refresh = false) => {
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAdminMetrics();
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load metrics.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadMetrics();
    } else {
      setIsLoading(false);
    }
  }, [isAdmin, loadMetrics]);

  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 8) + 82;

  if (!isAdmin) {
    return (
      <AuroraBackground>
        <SafeAreaView className="flex-1 items-center justify-center px-6">
          <View className="w-full max-w-[320px] bg-white rounded-3xl p-6 border border-slate-200/60 items-center">
            <View className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 items-center justify-center mb-3">
              <ShieldAlert size={24} color="#E11D48" />
            </View>
            <Text className="text-base font-extrabold text-[#0F172A] mb-1">
              Admin Access Required
            </Text>
            <Text className="text-xs text-[#64748B] text-center leading-relaxed">
              This console is restricted to administrator accounts.
            </Text>
          </View>
        </SafeAreaView>
      </AuroraBackground>
    );
  }

  return (
    <AuroraBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="px-5 py-3 flex-row justify-between items-center border-b border-slate-200/60 bg-[#F9F9FB]/90 h-14">
          <View className="flex-row items-center gap-2">
            <View className="w-7 h-7 rounded-xl bg-indigo-50 border border-indigo-100 items-center justify-center">
              <ShieldCheck size={16} color="#4F46E5" />
            </View>
            <Text className="text-base font-extrabold text-[#0F172A] tracking-tight">
              Admin Console
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5 bg-emerald-50 border border-emerald-200/80 rounded-full px-3 py-1">
            <View className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <Text className="text-[11px] font-bold text-emerald-700">Live DB</Text>
          </View>
        </View>

        <ScrollView
          className="flex-1 px-4 mt-4"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: bottomPadding }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => loadMetrics(true)}
              tintColor="#0F172A"
            />
          }
        >
          {isLoading ? (
            <View className="py-16 items-center justify-center">
              <ActivityIndicator size="large" color="#4F46E5" />
              <Text className="text-xs text-[#64748B] mt-3 font-medium">
                Loading live platform metrics...
              </Text>
            </View>
          ) : error ? (
            <View className="bg-rose-50 border border-rose-200 rounded-3xl p-6 items-center">
              <Text className="text-sm font-bold text-[#0F172A] mb-1">
                Couldn't load console
              </Text>
              <Text className="text-xs text-rose-700 text-center mb-4">
                {error}
              </Text>
              <View className="w-32">
                <Button label="Retry" size="sm" onPress={() => loadMetrics()} />
              </View>
            </View>
          ) : (
            <>
              {/* Row 1: Primary Totals */}
              <View className="flex-row gap-3 mb-3">
                <StatCard
                  icon={Users}
                  value={formatStat(metrics?.totalUsers ?? null)}
                  label="Profiles Visible"
                  accent="indigo"
                />
                <StatCard
                  icon={FileText}
                  value={formatStat(metrics?.totalContent ?? null)}
                  label="Catalog Items"
                  accent="emerald"
                />
              </View>

              {/* Row 2: Activity Breakdown */}
              <View className="flex-row gap-2.5 mb-3">
                <StatCard
                  icon={Heart}
                  value={formatStat(metrics?.totalLikes ?? null)}
                  label="Likes"
                  accent="rose"
                />
                <StatCard
                  icon={Bookmark}
                  value={formatStat(metrics?.totalSaves ?? null)}
                  label="Saves"
                  accent="amber"
                />
              </View>

              <View className="flex-row gap-2.5 mb-4">
                <StatCard
                  icon={MessageCircle}
                  value={formatStat(metrics?.totalMessages ?? null)}
                  label="Chat Messages"
                  accent="indigo"
                />
                <StatCard
                  icon={HardDrive}
                  value={formatStat(metrics?.totalFiles ?? null)}
                  label="Stored Files"
                  accent="emerald"
                />
              </View>

              {/* RLS Notice Banner */}
              <BentoCard variant="lavender" className="p-4 mb-5">
                <View className="flex-row items-center gap-2 mb-1">
                  <Activity size={14} color="#4F46E5" />
                  <Text className="text-xs font-extrabold text-[#0F172A]">
                    Row-Level Security Scope
                  </Text>
                </View>
                <Text className="text-[11px] text-[#475569] leading-relaxed">
                  Counts reflect live rows accessible to your admin session. Apply migration 0007 to enable global cross-user admin read policies.
                </Text>
              </BentoCard>

              {/* Top Liked Content */}
              <View className="mb-5">
                <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
                  Most Liked Content
                </Text>
                <View className="bg-white border border-slate-200/60 rounded-3xl p-4">
                  {!metrics?.topContent.length ? (
                    <Text className="text-xs text-[#64748B] text-center py-3">
                      No engagement data yet.
                    </Text>
                  ) : (
                    metrics.topContent.map((content, idx) => (
                      <View
                        key={content.id}
                        className={`flex-row items-center justify-between ${
                          idx < metrics.topContent.length - 1
                            ? "pb-3 mb-3 border-b border-slate-100"
                            : ""
                        }`}
                      >
                        <View className="flex-row items-center gap-3 flex-1 pr-3">
                          <View className="w-7 h-7 rounded-xl bg-indigo-50 items-center justify-center border border-indigo-100">
                            <Text className="text-indigo-700 font-extrabold text-xs">
                              {idx + 1}
                            </Text>
                          </View>
                          <Text
                            className="text-[#0F172A] font-bold text-xs flex-1"
                            numberOfLines={1}
                          >
                            {content.title}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-1 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-100">
                          <Heart size={11} color="#E11D48" fill="#E11D48" />
                          <Text className="text-[11px] text-rose-700 font-bold">
                            {content.likes}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </View>

              {/* Recent Signups */}
              <View className="mb-4">
                <Text className="text-xs font-extrabold text-[#64748B] uppercase tracking-wider mb-2.5 px-1">
                  Recent Learners
                </Text>
                <View className="bg-white border border-slate-200/60 rounded-3xl p-4">
                  {!metrics?.recentUsers.length ? (
                    <Text className="text-xs text-[#64748B] text-center py-3">
                      No profiles visible yet.
                    </Text>
                  ) : (
                    metrics.recentUsers.map((user, idx) => (
                      <View
                        key={user.id}
                        className={`flex-row items-center justify-between ${
                          idx < metrics.recentUsers.length - 1
                            ? "pb-3 mb-3 border-b border-slate-100"
                            : ""
                        }`}
                      >
                        <View className="flex-row items-center gap-3 flex-1">
                          <View className="w-8 h-8 rounded-2xl bg-indigo-50 items-center justify-center border border-indigo-100">
                            <Text className="text-indigo-700 font-bold text-xs">
                              {user.name.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View className="flex-1">
                            <Text className="text-xs font-bold text-[#0F172A]">
                              {user.name}
                            </Text>
                            <Text className="text-[10px] text-[#94A3B8] font-medium">
                              {new Date(user.createdAt).toLocaleDateString()}
                            </Text>
                          </View>
                        </View>
                        <View className="bg-slate-50 border border-slate-200/70 px-2.5 py-0.5 rounded-full">
                          <Text className="text-[10px] font-bold text-[#475569] uppercase">
                            {user.role}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </AuroraBackground>
  );
}
