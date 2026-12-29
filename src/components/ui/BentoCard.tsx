import React, { useRef } from "react";
import { View, Pressable, type StyleProp, type ViewStyle, Animated } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { shadows } from "../../theme/shadows";
import { colors } from "../../theme/colors";

export type BentoVariant =
  | "default"
  | "lavender"
  | "peach"
  | "mint"
  | "sky"
  | "rose";

interface BentoCardProps {
  children: React.ReactNode;
  variant?: BentoVariant;
  className?: string;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

const GRADIENT_MAP: Record<BentoVariant, readonly [string, string] | null> = {
  default: null,
  lavender: colors.pastel.lavenderGradient,
  peach: colors.pastel.peachGradient,
  mint: colors.pastel.mintGradient,
  sky: colors.pastel.blueGradient,
  rose: colors.pastel.roseGradient,
};

export function BentoCard({
  children,
  variant = "default",
  className = "",
  style,
  onPress,
  disabled,
  accessibilityLabel,
}: BentoCardProps) {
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

  const gradientColors = GRADIENT_MAP[variant];

  const cardContent = (
    <View
      className={`relative overflow-hidden bg-card rounded-3xl border border-slate-200/60 ${className}`}
      style={[shadows.sm, style]}
    >
      {gradientColors ? (
        <LinearGradient
          colors={gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
          pointerEvents="none"
        />
      ) : null}
      {children}
    </View>
  );

  if (!onPress) {
    return cardContent;
  }

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled: !!disabled }}
      >
        {cardContent}
      </Pressable>
    </Animated.View>
  );
}
