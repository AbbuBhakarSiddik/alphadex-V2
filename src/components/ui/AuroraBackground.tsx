import React from "react";
import { View, StyleSheet, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

interface AuroraBackgroundProps {
  children?: React.ReactNode;
}

export function AuroraBackground({ children }: AuroraBackgroundProps) {
  const { width, height } = useWindowDimensions();

  return (
    <View className="flex-1 bg-[#F9F9FB]">
      {/* Soft Modern Bento Pastel Ambient Glow Layer */}
      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        className="overflow-hidden"
      >
        {/* Top-Right Ambient Lavender Halo */}
        <LinearGradient
          colors={["rgba(237, 233, 254, 0.70)", "rgba(224, 231, 255, 0.25)", "transparent"]}
          start={{ x: 0.8, y: 0 }}
          end={{ x: 0.2, y: 0.6 }}
          style={{
            position: "absolute",
            top: -60,
            right: -60,
            width: width * 0.9,
            height: width * 0.9,
            borderRadius: 9999,
          }}
        />

        {/* Center-Left Ambient Peach Glow */}
        <LinearGradient
          colors={["rgba(255, 237, 213, 0.55)", "rgba(254, 243, 199, 0.20)", "transparent"]}
          start={{ x: 0, y: 0.3 }}
          end={{ x: 0.8, y: 0.8 }}
          style={{
            position: "absolute",
            top: height * 0.3,
            left: -80,
            width: width * 0.85,
            height: width * 0.85,
            borderRadius: 9999,
          }}
        />

        {/* Bottom-Right Ambient Mint / Teal Glow */}
        <LinearGradient
          colors={["rgba(236, 253, 245, 0.60)", "rgba(204, 251, 241, 0.20)", "transparent"]}
          start={{ x: 0.9, y: 0.8 }}
          end={{ x: 0.1, y: 0.2 }}
          style={{
            position: "absolute",
            bottom: -60,
            right: -60,
            width: width * 0.95,
            height: width * 0.95,
            borderRadius: 9999,
          }}
        />
      </View>

      {/* Screen Content Layer */}
      {children}
    </View>
  );
}
