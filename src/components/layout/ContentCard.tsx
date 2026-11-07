import React from "react";
import { View, Text, Image, Share, Alert, Platform } from "react-native";
import { Bookmark, Share2, MoreVertical, Sparkles } from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import type { ScoredContentItem } from "../../features/feed/types";
import { SourceBadge } from "./SourceBadge";
import { LikeHeartButton } from "../animations/LikeHeartButton";
import { AnimatedPressable } from "../animations/AnimatedPressable";

type Props = {
  item: ScoredContentItem;
  onLike: () => void;
  onSave: () => void;
  index?: number;
};

function formatRelativeTime(dateString?: string | null): string {
  if (!dateString) return "Recent";
  try {
    const diffMs = Date.now() - new Date(dateString).getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours < 1) return "Just now";
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    const diffWeeks = Math.floor(diffDays / 7);
    if (diffWeeks < 4) return `${diffWeeks}w ago`;
    return `${Math.floor(diffDays / 30)}mo ago`;
  } catch {
    return "Recent";
  }
}

export function ContentCard({ item, onLike, onSave, index = 0 }: Props) {
  const isFeatured = item.score > 0.82;

  const channelName = String(
    item.metadata?.channel_title ??
    item.metadata?.author ??
    (item.source === "youtube" ? "Engineering Deep Dive" : "Tech Dispatch")
  );

  const durationBadge = String(
    item.metadata?.duration ??
    item.metadata?.read_time ??
    (item.source === "youtube" ? "14:25" : "6 min")
  );

  const initialLetter = channelName.charAt(0).toUpperCase() || "A";

  const handleShare = async () => {
    try {
      await Share.share({
        title: item.title,
        message: `${item.title} - Shared from Alphadex`,
      });
    } catch {
      // Ignored
    }
  };

  const handleOptions = () => {
    Alert.alert(channelName, item.title, [
      { text: "Not interested in this", style: "destructive" },
      { text: "Don't recommend this channel" },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const CardBody = (
    <View
      className="bg-white rounded-3xl overflow-hidden border border-black/[0.04] mb-4"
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
      {/* 16:9 Fluid Responsive Thumbnail */}
      <View className="relative w-full aspect-video bg-slate-100 overflow-hidden">
        {item.thumbnail_url ? (
          <Image
            source={{ uri: item.thumbnail_url }}
            className="w-full h-full"
            resizeMode="cover"
          />
        ) : (
          <View className="w-full h-full items-center justify-center bg-slate-100">
            <Sparkles size={32} color="#94A3B8" />
          </View>
        )}

        {/* Featured Tag: Top-Left */}
        {isFeatured && (
          <View className="absolute top-3 left-3 bg-amber-50/95 border border-amber-200/80 px-2.5 py-1 rounded-full flex-row items-center gap-1 shadow-xs">
            <Sparkles size={10} color="#D97706" />
            <Text className="text-[10px] font-extrabold text-amber-800 tracking-wider uppercase">
              TOP PICK
            </Text>
          </View>
        )}

        {/* Duration Badge: Bottom-Right Overlay */}
        <View className="absolute bottom-2.5 right-2.5 bg-black/80 px-2.5 py-0.5 rounded-full border border-white/20">
          <Text className="text-[10px] font-bold text-white tracking-wide">
            {durationBadge}
          </Text>
        </View>
      </View>

      {/* Info Block (Avatar + Title & Metadata) */}
      <View className="p-4">
        <View className="flex-row items-start gap-3">
          {/* Creator / Channel Avatar with soft pastel background */}
          <View className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100/60 items-center justify-center mt-0.5 shadow-xs">
            <Text className="text-indigo-600 text-xs font-bold">{initialLetter}</Text>
          </View>

          {/* Title & Metadata */}
          <View className="flex-1">
            <Text
              className="text-[#0F172A] text-base font-bold leading-5 tracking-tight"
              numberOfLines={2}
            >
              {item.title}
            </Text>

            <View className="flex-row items-center gap-1.5 mt-1.5 flex-wrap">
              <SourceBadge source={item.source} />
              <Text className="text-[#64748B] text-xs font-medium" numberOfLines={1}>
                {channelName}
              </Text>
              <Text className="text-[#CBD5E1] text-xs">•</Text>
              <Text className="text-[#94A3B8] text-xs">
                {formatRelativeTime(item.published_at)}
              </Text>
            </View>
          </View>

          {/* Overflow Menu */}
          <AnimatedPressable
            onPress={handleOptions}
            className="p-1.5 rounded-full active:bg-slate-100"
            hitSlop={10}
          >
            <MoreVertical size={16} color="#64748B" />
          </AnimatedPressable>
        </View>

        {/* Interactive Action Bar */}
        <View className="flex-row items-center justify-between mt-3.5 pt-3 border-t border-slate-100">
          <View className="flex-row items-center gap-2">
            {/* Animated Like Heart */}
            <LikeHeartButton
              isLiked={item.liked}
              onPress={onLike}
            />

            {/* Bookmark / Save */}
            <AnimatedPressable
              onPress={onSave}
              className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-full border ${
                item.saved
                  ? "bg-amber-50 border-amber-200"
                  : "bg-slate-50 border-slate-100 active:bg-slate-100"
              }`}
            >
              <Bookmark
                size={14}
                color={item.saved ? "#D97706" : "#64748B"}
                fill={item.saved ? "#D97706" : "none"}
                strokeWidth={1.8}
              />
              <Text
                className={`text-xs font-semibold ${
                  item.saved ? "text-amber-800" : "text-[#64748B]"
                }`}
              >
                {item.saved ? "Saved" : "Save"}
              </Text>
            </AnimatedPressable>
          </View>

          {/* Share Button */}
          <AnimatedPressable
            onPress={handleShare}
            className="w-8 h-8 rounded-full items-center justify-center bg-slate-50 border border-slate-100 active:bg-slate-100"
            hitSlop={8}
          >
            <Share2 size={14} color="#64748B" strokeWidth={1.8} />
          </AnimatedPressable>
        </View>
      </View>
    </View>
  );

  if (index < 6) {
    return (
      <Animated.View entering={FadeInDown.delay(index * 60).duration(280)}>
        {CardBody}
      </Animated.View>
    );
  }

  return CardBody;
}
