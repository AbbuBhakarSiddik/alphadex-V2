import React, { useRef } from "react";
import { Pressable, Text, Animated, View } from "react-native";

type Props = {
  label: string;
  isActive?: boolean;
  onPress?: () => void;
  icon?: React.ComponentType<any>;
  compact?: boolean;
};

export function Chip({ label, isActive, onPress, icon: Icon, compact }: Props) {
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
        accessibilityRole="button"
        accessibilityState={{ selected: !!isActive }}
        className={`flex-row items-center justify-center border ${
          compact ? "px-3 py-1.5 rounded-full" : "px-3.5 py-2 rounded-2xl"
        } ${
          isActive
            ? "bg-[#0F172A] border-[#0F172A]"
            : "bg-white border-slate-200/80 active:bg-slate-50"
        }`}
      >
        {Icon ? (
          <View className="mr-1.5">
            <Icon
              size={compact ? 13 : 15}
              color={isActive ? "#FFFFFF" : "#64748B"}
              strokeWidth={1.9}
            />
          </View>
        ) : null}
        <Text
          className={`text-xs ${
            isActive ? "text-white font-semibold" : "text-[#334155] font-medium"
          }`}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
