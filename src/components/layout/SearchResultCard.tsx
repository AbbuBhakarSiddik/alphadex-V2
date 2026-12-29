import React from "react";
import { View, Text, Image } from "react-native";
import { CirclePlay, Newspaper, FileText, ExternalLink } from "lucide-react-native";
import type { SearchResult } from "../../features/search/types";
import { AnimatedPressable } from "../animations/AnimatedPressable";
import { openSafeUrl } from "../../lib/url";
import { shadows } from "../../theme/shadows";
import { colors } from "../../theme/colors";

type Props = { item: SearchResult };

function formatDate(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function SearchResultCard({ item }: Props) {
  const isVideo = item.type === "youtube";
  const isPaper = item.type === "paper";
  const dateLabel = formatDate(item.publishedAt);

  return (
    <AnimatedPressable
      onPress={() => openSafeUrl(item.url)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.title}`}
      className="bg-white rounded-3xl mb-3.5 overflow-hidden border border-slate-200/60"
      style={shadows.sm}
    >
      {item.thumbnailUrl ? (
        <View className="relative w-full aspect-video bg-slate-100">
          <Image
            source={{ uri: item.thumbnailUrl }}
            className="w-full h-full"
            resizeMode="cover"
          />
          <View className="absolute bottom-2.5 right-2.5 bg-slate-900/80 px-2.5 py-0.5 rounded-full">
            <Text className="text-[10px] font-bold text-white tracking-wider uppercase">
              {isVideo ? "Video" : isPaper ? "Paper" : "Article"}
            </Text>
          </View>
        </View>
      ) : null}

      <View className="p-4">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center gap-2">
            {isVideo ? (
              <View className="flex-row items-center gap-1 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200/60">
                <CirclePlay size={11} color="#EF4444" strokeWidth={2} />
                <Text className="text-[10px] font-bold text-rose-700 uppercase tracking-wide">
                  Video
                </Text>
              </View>
            ) : isPaper ? (
              <View className="flex-row items-center gap-1 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200/60">
                <FileText size={11} color="#7C3AED" strokeWidth={2} />
                <Text className="text-[10px] font-bold text-purple-700 uppercase tracking-wide">
                  Research Paper
                </Text>
              </View>
            ) : (
              <View className="flex-row items-center gap-1 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200/60">
                <Newspaper size={11} color="#4F46E5" strokeWidth={2} />
                <Text className="text-[10px] font-bold text-indigo-700 uppercase tracking-wide">
                  Article
                </Text>
              </View>
            )}
            {dateLabel ? (
              <Text className="text-[11px] text-ink-secondary font-medium">
                {dateLabel}
              </Text>
            ) : null}
          </View>
          <ExternalLink size={14} color={colors.ink.secondary} />
        </View>

        <Text
          className="text-ink text-[15px] font-bold leading-snug tracking-tight mb-1"
          numberOfLines={2}
        >
          {item.title}
        </Text>

        {item.description ? (
          <Text className="text-ink-secondary text-xs leading-relaxed" numberOfLines={3}>
            {item.description}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  );
}
