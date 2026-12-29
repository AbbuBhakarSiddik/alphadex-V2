import React from "react";
import { View, Text } from "react-native";
import { shadows } from "../../theme/shadows";
import { colors } from "../../theme/colors";

type Props = {
  icon: React.ComponentType<any>;
  value: string;
  label: string;
  delta?: string;
  deltaPositive?: boolean;
  accent?: "indigo" | "emerald" | "amber" | "rose";
};

const ACCENT_MAP = {
  indigo: { bg: "bg-indigo-50", border: "border-indigo-100", color: colors.brand.indigo },
  emerald: { bg: "bg-emerald-50", border: "border-emerald-100", color: "#059669" },
  amber: { bg: "bg-amber-50", border: "border-amber-100", color: "#D97706" },
  rose: { bg: "bg-rose-50", border: "border-rose-100", color: "#E11D48" },
};

export function StatCard({
  icon: Icon,
  value,
  label,
  delta,
  deltaPositive = true,
  accent = "indigo",
}: Props) {
  const palette = ACCENT_MAP[accent];

  return (
    <View
      className="bg-white rounded-3xl p-4 flex-1 border border-slate-200/60"
      style={shadows.sm}
    >
      <View
        className={`w-9 h-9 rounded-2xl ${palette.bg} items-center justify-center mb-2.5 border ${palette.border}`}
      >
        <Icon size={17} color={palette.color} strokeWidth={1.9} />
      </View>
      <Text className="text-xl font-extrabold text-ink tracking-tight">
        {value}
      </Text>
      <Text className="text-[11px] text-ink-secondary mt-0.5 font-medium">{label}</Text>
      {delta ? (
        <Text
          className={`text-[11px] font-bold mt-1.5 ${
            deltaPositive ? "text-emerald-700" : "text-rose-700"
          }`}
        >
          {delta}
        </Text>
      ) : null}
    </View>
  );
}
