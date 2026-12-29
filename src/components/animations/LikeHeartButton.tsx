import React, { useEffect, useRef } from "react";
import { View, Text, Pressable, Animated } from "react-native";
import { Heart } from "lucide-react-native";
import { colors } from "../../theme/colors";

interface LikeHeartButtonProps {
  isLiked: boolean;
  count?: number;
  onPress: () => void;
  size?: number;
}

export function LikeHeartButton({
  isLiked,
  count,
  onPress,
  size = 18,
}: LikeHeartButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isLiked) {
      Animated.sequence([
        Animated.spring(scale, {
          toValue: 1.35,
          useNativeDriver: true,
          tension: 400,
          friction: 10,
        }),
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          tension: 300,
          friction: 14,
        }),
      ]).start();
    } else {
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        tension: 300,
        friction: 14,
      }).start();
    }
  }, [isLiked]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={isLiked ? "Unlike item" : "Like item"}
      accessibilityState={{ selected: isLiked }}
      className={`min-h-[36px] flex-row items-center gap-1.5 py-1.5 px-3 rounded-full border ${
        isLiked
          ? "bg-rose-50 border-rose-200"
          : "bg-slate-50 border-slate-200/70 active:bg-slate-100"
      }`}
      hitSlop={6}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Heart
          size={size}
          color={isLiked ? "#E11D48" : colors.ink.secondary}
          fill={isLiked ? "#E11D48" : "transparent"}
          strokeWidth={1.8}
        />
      </Animated.View>
      {count !== undefined && count > 0 && (
        <Text
          className={`text-xs font-semibold ${
            isLiked ? "text-rose-700" : "text-ink-secondary"
          }`}
        >
          {count >= 1000 ? `${(count / 1000).toFixed(1)}k` : count}
        </Text>
      )}
    </Pressable>
  );
}
