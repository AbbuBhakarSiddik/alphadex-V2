import React from "react";
import { View, Text, Image, Linking, Platform } from "react-native";
import { CirclePlay, Newspaper, FileText, ExternalLink } from "lucide-react-native";
import type { SearchResult } from "../../features/search/types";
import { AnimatedPressable } from "../animations/AnimatedPressable";

type Props = { item: SearchResult };

export function SearchResultCard({ item }: Props) {
  const isVideo = item.type === "youtube";
  const isPaper = item.type === "paper";

  return (
    <AnimatedPressable
      onPress={() => Linking.openURL(item.url)}
      className="bg-white rounded-3xl mb-4 overflow-hidden border border-black/[0.04]"
      style={Platform.select({
        ios: {
          shadowColor: "#0F172A",
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.04,
          shadowRadius: 10,
        },
        android: {
          elevation: 2,
        },
      })}
    >
      {item.thumbnailUrl ? (
        <View className="relative w-full aspect-video bg-slate-100">
          <Image
            source={{ uri: item.thumbnailUrl }}
            className="w-full h-full"
            resizeMode="cover"
          />
          <View className="absolute bottom-2 right-2 bg-white/90 px-2.5 py-1 rounded-full border border-black/[0.06] shadow-xs">
            <Text className="text-[10px] font-bold text-[#0F172A] tracking-wider uppercase">
              {isVideo ? "Video" : isPaper ? "Paper / PDF" : "Article"}
            </Text>
          </View>
        </View>
      ) : null}

      <View className="p-4">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center gap-1.5">
            {isVideo ? (
              <View className="flex-row items-center gap-1 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
                <CirclePlay size={11} color="#EF4444" strokeWidth={2} />
                <Text className="text-[10px] font-bold text-rose-700 uppercase">Video</Text>
              </View>
            ) : isPaper ? (
              <View className="flex-row items-center gap-1 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100">
                <FileText size={11} color="#7C3AED" strokeWidth={2} />
                <Text className="text-[10px] font-bold text-purple-700 uppercase">Research Paper</Text>
              </View>
            ) : (
              <View className="flex-row items-center gap-1 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100">
                <Newspaper size={11} color="#4F46E5" strokeWidth={2} />
                <Text className="text-[10px] font-bold text-indigo-700 uppercase">Article</Text>
              </View>
            )}
          </View>
          <ExternalLink size={14} color="#64748B" />
        </View>

        <Text
          className="text-[#0F172A] text-sm font-bold leading-snug tracking-tight mb-1"
          numberOfLines={2}
        >
          {item.title}
        </Text>

        {item.description ? (
          <Text className="text-[#64748B] text-xs leading-relaxed" numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  );
}