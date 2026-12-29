import React from "react";
import { View, Text, Image, Share, Alert, Pressable } from "react-native";
import {
  Bookmark,
  Share2,
  MoreVertical,
  Sparkles,
  ExternalLink,
  CirclePlay,
  Newspaper,
} from "lucide-react-native";
import type { ScoredContentItem } from "../../features/feed/types";
import { SourceBadge } from "./SourceBadge";
import { LikeHeartButton } from "../animations/LikeHeartButton";
import { AnimatedPressable } from "../animations/AnimatedPressable";
import { getContentItemUrl, openSafeUrl } from "../../lib/url";
import { shadows } from "../../theme/shadows";
import { colors } from "../../theme/colors";

type Props = {
  item: ScoredContentItem;
  onLike: () => void;
  onSave: () => void;
  onAskTutor?: (item: ScoredContentItem) => void;
  onDismiss?: (itemId: string) => void;
  index?: number;
};

function formatRelativeTime(dateString?: string | null): string {
  if (!dateString) return "Recent";
  const timestamp = new Date(dateString).getTime();
  if (Number.isNaN(timestamp)) return "Recent";

  const diffMs = Math.max(0, Date.now() - timestamp);
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 4) return `${diffWeeks}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}

export function ContentCard({ item, onLike, onSave, onAskTutor, onDismiss }: Props) {
  // Scoring formula produces values roughly 0–96+; highlight strong matches cleanly.
  const isFeatured = item.score >= 58;
  const itemUrl = getContentItemUrl(item.source, item.external_id);

  const rawChannel =
    typeof item.metadata?.channel_title === "string" && item.metadata.channel_title.trim()
      ? item.metadata.channel_title.trim()
      : typeof item.metadata?.source_name === "string" && item.metadata.source_name.trim()
      ? item.metadata.source_name.trim()
      : typeof item.metadata?.author === "string" && item.metadata.author.trim()
      ? item.metadata.author.trim()
      : null;

  const channelName = rawChannel ?? (item.source === "youtube" ? "YouTube" : "Article");

  const durationBadge =
    typeof item.metadata?.duration === "string" && item.metadata.duration.trim()
      ? item.metadata.duration.trim()
      : typeof item.metadata?.read_time === "string" && item.metadata.read_time.trim()
      ? item.metadata.read_time.trim()
      : null;

  const initialLetter = channelName.charAt(0).toUpperCase() || "A";

  const handleOpen = () => {
    openSafeUrl(itemUrl);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        title: item.title,
        message: itemUrl ? `${item.title}\n${itemUrl}` : item.title,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleOptions = () => {
    const actions: {
      text: string;
      style?: "default" | "cancel" | "destructive";
      onPress?: () => void;
    }[] = [
      { text: item.source === "youtube" ? "Watch Video" : "Read Article", onPress: handleOpen },
      { text: item.saved ? "Remove from Saved" : "Save for Later", onPress: onSave },
    ];

    if (onAskTutor) {
      actions.push({ text: "Ask AI Tutor about this", onPress: () => onAskTutor(item) });
    }

    actions.push({ text: "Share", onPress: handleShare });

    if (onDismiss) {
      actions.push({
        text: "Hide from Feed",
        style: "destructive",
        onPress: () => onDismiss(item.id),
      });
    }

    actions.push({ text: "Cancel", style: "cancel" });

    Alert.alert(channelName, item.title, actions);
  };

  return (
    <View
      className="bg-white rounded-3xl overflow-hidden border border-slate-200/60 mb-4"
      style={shadows.sm}
    >
      {/* Tappable Content Body */}
      <Pressable
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={`Open ${item.title}`}
        className="active:opacity-95"
      >
        {/* 16:9 Responsive Thumbnail */}
        <View className="relative w-full aspect-video bg-slate-100 overflow-hidden">
          {item.thumbnail_url ? (
            <Image
              source={{ uri: item.thumbnail_url }}
              className="w-full h-full"
              resizeMode="cover"
            />
          ) : (
            <View className="w-full h-full items-center justify-center bg-slate-100">
              {item.source === "youtube" ? (
                <CirclePlay size={34} color={colors.ink.secondary} strokeWidth={1.5} />
              ) : (
                <Newspaper size={34} color={colors.ink.secondary} strokeWidth={1.5} />
              )}
            </View>
          )}

          {/* Top-Pick Tag */}
          {isFeatured ? (
            <View className="absolute top-3 left-3 bg-amber-50/95 border border-amber-200/80 px-2.5 py-1 rounded-full flex-row items-center gap-1">
              <Sparkles size={10} color="#D97706" />
              <Text className="text-[10px] font-extrabold text-amber-800 tracking-wider uppercase">
                Top Pick
              </Text>
            </View>
          ) : null}

          {/* Real Duration Badge (only shown when metadata includes it) */}
          {durationBadge ? (
            <View className="absolute bottom-2.5 right-2.5 bg-slate-900/85 px-2.5 py-0.5 rounded-full">
              <Text className="text-[10px] font-bold text-white tracking-wide">
                {durationBadge}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Info Block */}
        <View className="px-4 pt-3.5 pb-1">
          <View className="flex-row items-start gap-3">
            <View className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-100 items-center justify-center mt-0.5">
              <Text className="text-indigo-700 text-xs font-extrabold">
                {initialLetter}
              </Text>
            </View>

            <View className="flex-1">
              <Text
                className="text-ink text-[15px] font-bold leading-5 tracking-tight"
                numberOfLines={2}
              >
                {item.title}
              </Text>

              <View className="flex-row items-center gap-1.5 mt-1.5 flex-wrap">
                <SourceBadge source={item.source} />
                {rawChannel ? (
                  <>
                    <Text
                      className="text-ink-secondary text-xs font-medium max-w-[140px]"
                      numberOfLines={1}
                    >
                      {rawChannel}
                    </Text>
                    <Text className="text-slate-300 text-xs">•</Text>
                  </>
                ) : null}
                <Text className="text-ink-secondary text-xs">
                  {formatRelativeTime(item.published_at)}
                </Text>
              </View>
            </View>

            <AnimatedPressable
              onPress={handleOptions}
              accessibilityRole="button"
              accessibilityLabel="More options"
              className="w-9 h-9 rounded-full items-center justify-center active:bg-slate-100"
              hitSlop={6}
            >
              <MoreVertical size={16} color={colors.ink.secondary} />
            </AnimatedPressable>
          </View>

          {item.description ? (
            <Text
              className="text-xs text-ink-secondary leading-4 mt-2.5"
              numberOfLines={2}
            >
              {item.description}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {/* Interactive Action Bar */}
      <View className="flex-row items-center justify-between px-4 py-3 mt-2 border-t border-slate-100">
        <View className="flex-row items-center gap-2">
          <LikeHeartButton isLiked={item.liked} onPress={onLike} size={16} />

          <AnimatedPressable
            onPress={onSave}
            accessibilityRole="button"
            accessibilityLabel={item.saved ? "Remove bookmark" : "Save item"}
            accessibilityState={{ selected: item.saved }}
            hitSlop={6}
            className={`min-h-[36px] flex-row items-center gap-1.5 px-3 py-1.5 rounded-full border ${
              item.saved
                ? "bg-amber-50 border-amber-200"
                : "bg-slate-50 border-slate-200/70 active:bg-slate-100"
            }`}
          >
            <Bookmark
              size={14}
              color={item.saved ? "#D97706" : colors.ink.secondary}
              fill={item.saved ? "#D97706" : "none"}
              strokeWidth={1.8}
            />
            <Text
              className={`text-xs font-semibold ${
                item.saved ? "text-amber-800" : "text-ink-secondary"
              }`}
            >
              {item.saved ? "Saved" : "Save"}
            </Text>
          </AnimatedPressable>

          {onAskTutor ? (
            <AnimatedPressable
              onPress={() => onAskTutor(item)}
              accessibilityRole="button"
              accessibilityLabel="Ask AI tutor about this item"
              hitSlop={6}
              className="min-h-[36px] flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-100 active:bg-indigo-100"
            >
              <Sparkles size={13} color={colors.brand.indigo} strokeWidth={2} />
              <Text className="text-xs font-semibold text-indigo-700">Explain</Text>
            </AnimatedPressable>
          ) : null}
        </View>

        <View className="flex-row items-center gap-1.5">
          <AnimatedPressable
            onPress={handleOpen}
            accessibilityRole="button"
            accessibilityLabel="Open link"
            className="w-9 h-9 rounded-full items-center justify-center bg-slate-50 border border-slate-200/70 active:bg-slate-100"
            hitSlop={6}
          >
            <ExternalLink size={14} color={colors.ink.secondary} strokeWidth={1.8} />
          </AnimatedPressable>
          <AnimatedPressable
            onPress={handleShare}
            accessibilityRole="button"
            accessibilityLabel="Share"
            className="w-9 h-9 rounded-full items-center justify-center bg-slate-50 border border-slate-200/70 active:bg-slate-100"
            hitSlop={6}
          >
            <Share2 size={14} color={colors.ink.secondary} strokeWidth={1.8} />
          </AnimatedPressable>
        </View>
      </View>
    </View>
  );
}
