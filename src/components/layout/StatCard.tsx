import React from "react";
import { View, Text, Platform } from "react-native";

type Props = {
  icon: React.ComponentType<any>;
  value: string;
  label: string;
  delta?: string;
  deltaPositive?: boolean;
};

export function StatCard({ icon: Icon, value, label, delta, deltaPositive = true }: Props) {
  return (
    <View
      className="bg-white rounded-3xl p-4 flex-1 border border-black/[0.04]"
      style={Platform.select({
        ios: {
          shadowColor: "#0F172A",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
        },
        android: {
          elevation: 2,
        },
      })}
    >
      <View className="w-10 h-10 rounded-2xl bg-indigo-50 items-center justify-center mb-3 border border-indigo-100/50">
        <Icon size={18} color="#4F46E5" strokeWidth={1.8} />
      </View>
      <Text className="text-2xl font-extrabold text-[#0F172A] tracking-tight">{value}</Text>
      <Text className="text-xs text-[#64748B] mt-0.5 font-medium">{label}</Text>
      {delta ? (
        <Text
          className={`text-xs font-bold mt-1.5 ${
            deltaPositive ? "text-emerald-600" : "text-rose-500"
          }`}
        >
          {delta}
        </Text>
      ) : null}
    </View>
  );
}
