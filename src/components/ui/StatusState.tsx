import React from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { AlertCircle, Inbox } from "lucide-react-native";
import { Button } from "./Button";
import { colors } from "../../theme/colors";
import { shadows } from "../../theme/shadows";

type Props = {
  mode: "loading" | "empty" | "error";
  title: string;
  message?: string;
  icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: "primary" | "secondary" | "outline";
  compact?: boolean;
};

/**
 * Shared state card for Loading, Empty, and Error (with optional Retry/CTA).
 */
export function StatusState({
  mode,
  title,
  message,
  icon: CustomIcon,
  actionLabel,
  onAction,
  actionVariant,
  compact = false,
}: Props) {
  if (mode === "loading") {
    return (
      <View
        className={`items-center justify-center ${
          compact
            ? "bg-card rounded-3xl p-8 border border-slate-200/60 my-3"
            : "flex-1 px-6 py-12"
        }`}
        style={compact ? shadows.sm : undefined}
        accessibilityRole="progressbar"
        accessibilityLabel={title}
      >
        <ActivityIndicator
          size={compact ? "small" : "large"}
          color={colors.brand.indigo}
        />
        <Text className="text-ink text-sm font-bold mt-3 text-center">
          {title}
        </Text>
        {message ? (
          <Text className="text-ink-secondary text-xs text-center mt-1 leading-relaxed max-w-[260px]">
            {message}
          </Text>
        ) : null}
      </View>
    );
  }

  const isError = mode === "error";
  const Icon = CustomIcon ?? (isError ? AlertCircle : Inbox);
  const iconColor = isError ? "#E11D48" : colors.brand.indigo;
  const resolvedVariant = actionVariant ?? (isError ? "primary" : "secondary");

  return (
    <View
      className={`w-full rounded-3xl p-6 items-center border ${
        isError
          ? "bg-rose-50 border-rose-200/80"
          : "bg-card border-slate-200/60"
      } ${compact ? "my-3" : "max-w-[340px] self-center"}`}
      style={!isError ? shadows.sm : undefined}
      accessibilityLiveRegion={isError ? "polite" : "none"}
    >
      <View
        className={`w-12 h-12 rounded-2xl items-center justify-center mb-3 border ${
          isError
            ? "bg-card border-rose-100"
            : "bg-indigo-50 border-indigo-100"
        }`}
      >
        <Icon size={22} color={iconColor} strokeWidth={1.9} />
      </View>

      <Text className="text-ink text-sm font-bold text-center mb-1">
        {title}
      </Text>

      {message ? (
        <Text
          className={`text-xs text-center leading-relaxed max-w-[260px] ${
            isError ? "text-rose-700" : "text-ink-secondary"
          } ${actionLabel && onAction ? "mb-4" : ""}`}
        >
          {message}
        </Text>
      ) : null}

      {actionLabel && onAction ? (
        <View className="min-w-[144px]">
          <Button
            label={actionLabel}
            onPress={onAction}
            variant={resolvedVariant}
            size="sm"
          />
        </View>
      ) : null}
    </View>
  );
}
