import React from "react";
import { View, Text, Pressable } from "react-native";
import { ArrowLeft } from "lucide-react-native";

type Props = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  left?: React.ReactNode;
  right?: React.ReactNode;
};

export function ScreenHeader({ title, subtitle, onBack, left, right }: Props) {
  return (
    <View className="px-5 py-3 min-h-[58px] flex-row items-center justify-between border-b border-slate-200/60 bg-[#F9F9FB]/90">
      <View className="flex-row items-center flex-1 mr-3">
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="w-9 h-9 bg-white border border-slate-200/70 rounded-2xl items-center justify-center mr-3 active:bg-slate-50"
          >
            <ArrowLeft size={18} color="#0F172A" strokeWidth={2} />
          </Pressable>
        ) : left ? (
          <View className="mr-2.5">{left}</View>
        ) : null}

        <View className="flex-1">
          <Text
            className="text-[16px] font-extrabold text-[#0F172A] tracking-tight"
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              className="text-[11px] text-[#64748B] font-medium mt-0.5"
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {right ? <View className="flex-row items-center gap-2">{right}</View> : null}
    </View>
  );
}
