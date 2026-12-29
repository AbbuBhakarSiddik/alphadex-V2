import React, { useRef } from "react";
import { Pressable, Text, Animated, View } from "react-native";
import { colors } from "../../theme/colors";

type Props = {
  label: string;
  isActive?: boolean;
  onPress?: () => void;
  icon?: React.ComponentType<any>;
  compact?: boolean;
  accessibilityLabel?: string;
};

export function Chip({
  label,
  isActive,
  onPress,
  icon: Icon,
  compact,
  accessibilityLabel,
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.95,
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

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        hitSlop={compact ? 8 : 4}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected: !!isActive }}
        className={`flex-row items-center justify-center border ${
          compact
            ? "min-h-[34px] px-3.5 py-1.5 rounded-full"
            : "min-h-[42px] px-4 py-2 rounded-2xl"
        } ${
          isActive
            ? "bg-ink border-ink"
            : "bg-card border-slate-200/80 active:bg-slate-50"
        }`}
      >
        {Icon ? (
          <View className="mr-1.5">
            <Icon
              size={compact ? 13 : 15}
              color={isActive ? colors.ink.white : colors.ink.secondary}
              strokeWidth={1.9}
            />
          </View>
        ) : null}
        <Text
          className={`text-xs ${
            isActive ? "text-white font-semibold" : "text-slate-700 font-medium"
          }`}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
