import React, { useRef } from "react";
import {
  Pressable,
  Text,
  ActivityIndicator,
  View,
  Animated,
} from "react-native";

type Props = {
  label: string;
  onPress: () => void;
  isLoading?: boolean;
  variant?: "primary" | "secondary" | "destructive" | "outline" | "ghost";
  disabled?: boolean;
  icon?: React.ReactNode;
  size?: "default" | "sm" | "lg";
  fullWidth?: boolean;
};

export function Button({
  label,
  onPress,
  isLoading,
  variant = "primary",
  disabled,
  icon,
  size = "default",
  fullWidth = true,
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.98,
      useNativeDriver: true,
      tension: 300,
      friction: 20,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      tension: 300,
      friction: 20,
    }).start();
  };

  const isPrimary = variant === "primary";
  const isSecondary = variant === "secondary";
  const isDestructive = variant === "destructive";
  const isOutline = variant === "outline";

  const sizeStyles = {
    sm: "py-2.5 px-4 rounded-xl",
    default: "py-3.5 px-6 rounded-2xl",
    lg: "py-4 px-8 rounded-3xl",
  }[size];

  const textSizes = {
    sm: "text-xs",
    default: "text-sm",
    lg: "text-base",
  }[size];

  let containerStyles = `${fullWidth ? "w-full" : ""} flex-row items-center justify-center `;
  let textStyles = `font-semibold text-center tracking-tight ${textSizes} `;

  if (isPrimary) {
    containerStyles +=
      "bg-[#0F172A] active:bg-[#1E293B] border border-[#0F172A]";
    textStyles += "text-white font-bold";
  } else if (isSecondary) {
    containerStyles +=
      "bg-white border border-slate-200/80 active:bg-slate-50";
    textStyles += "text-[#0F172A]";
  } else if (isDestructive) {
    containerStyles +=
      "bg-rose-50 border border-rose-200/80 active:bg-rose-100";
    textStyles += "text-rose-600 font-bold";
  } else if (isOutline) {
    containerStyles +=
      "bg-transparent border border-slate-300 active:bg-slate-100/60";
    textStyles += "text-[#0F172A]";
  } else {
    containerStyles += "bg-transparent active:bg-slate-100/60";
    textStyles += "text-[#64748B]";
  }

  const spinnerColor = isPrimary ? "#FFFFFF" : isDestructive ? "#E11D48" : "#0F172A";

  return (
    <Animated.View
      style={{ transform: [{ scale }], width: fullWidth ? "100%" : undefined }}
    >
      <Pressable
        onPress={onPress}
        disabled={disabled || isLoading}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!(disabled || isLoading), busy: !!isLoading }}
        className={`${containerStyles} ${sizeStyles} ${
          disabled || isLoading ? "opacity-50" : ""
        }`}
      >
        {isLoading ? (
          <ActivityIndicator color={spinnerColor} size="small" />
        ) : (
          <View className="flex-row items-center justify-center gap-2">
            {icon ? <View>{icon}</View> : null}
            <Text className={textStyles}>{label}</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}
