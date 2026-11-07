import React from "react";
import { View, Text } from "react-native";
import { CirclePlay, Newspaper } from "lucide-react-native";

type Props = {
  source: "youtube" | "news";
};

export function SourceBadge({ source }: Props) {
  if (source === "youtube") {
    return (
      <View className="flex-row items-center gap-1.5 bg-rose-50 border border-rose-200/60 rounded-full px-2.5 py-0.5 self-start shadow-xs">
        <CirclePlay size={11} color="#EF4444" strokeWidth={2} />
        <Text className="text-[10px] font-bold text-rose-700 uppercase tracking-wider">
          YouTube
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-row items-center gap-1.5 bg-indigo-50 border border-indigo-100 rounded-full px-2.5 py-0.5 self-start shadow-xs">
      <Newspaper size={11} color="#4F46E5" strokeWidth={2} />
      <Text className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
        Article
      </Text>
    </View>
  );
}
