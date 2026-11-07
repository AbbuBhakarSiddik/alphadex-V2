import React from "react";
import { View, StyleSheet, type StyleProp, type ViewStyle, Platform } from "react-native";
import { BlurView } from "expo-blur";

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
  intensity?: number;
  hasSpecularBorder?: boolean;
}

export function GlassCard({
  children,
  style,
  className = "",
  intensity = 40,
  hasSpecularBorder = true,
}: GlassCardProps) {
  return (
    <View
      className={`rounded-3xl overflow-hidden border border-black/[0.04] ${className}`}
      style={[
        Platform.select({
          ios: {
            shadowColor: "#0F172A",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.04,
            shadowRadius: 12,
          },
          android: {
            elevation: 2,
          },
        }),
        {
          backgroundColor:
            Platform.OS === "ios"
              ? "rgba(255, 255, 255, 0.82)"
              : "rgba(255, 255, 255, 0.95)",
        },
        style,
      ]}
    >
      <BlurView
        intensity={intensity}
        tint="light"
        style={StyleSheet.absoluteFill}
      />
      {hasSpecularBorder && (
        <View
          pointerEvents="none"
          className="absolute top-0 left-0 right-0 h-[1px] bg-white/80"
        />
      )}
      {children}
    </View>
  );
}
