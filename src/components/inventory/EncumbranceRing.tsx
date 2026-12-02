import { useTheme } from "@/stores/ThemeContext";
import React from "react";
import { View } from "react-native";

const RING_SIZE = 38; // Radial load gauge diameter sized to fit beside 2-line metrics
const RING_HALF = RING_SIZE / 2;

interface EncumbranceRingProps {
  ratio: number;
  color: string;
}

const EncumbranceRing: React.FC<EncumbranceRingProps> = ({ ratio, color }) => {
  const theme = useTheme();
  const trackColor = theme.colors.border;
  const strokeWidth = theme.spacing.xs;
  const radiusFull = theme.radius.full;

  const rightDeg = Math.min(ratio, 0.5) * 360;
  const leftDeg = Math.max(0, ratio - 0.5) * 360;

  if (ratio >= 1) {
    return (
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: RING_SIZE,
          height: RING_SIZE,
          borderRadius: radiusFull,
          borderWidth: strokeWidth,
          borderColor: color,
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: RING_SIZE,
        height: RING_SIZE,
        position: "relative",
        flexShrink: 0,
      }}
    >
      <View
        style={{
          width: RING_SIZE,
          height: RING_SIZE,
          borderRadius: radiusFull,
          borderWidth: strokeWidth,
          borderColor: trackColor,
        }}
      />

      {ratio > 0 ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: RING_HALF,
            height: RING_SIZE,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              width: RING_SIZE,
              height: RING_SIZE,
              borderRadius: radiusFull,
              borderWidth: strokeWidth,
              borderColor: "transparent",
              borderTopColor: color,
              borderRightColor: color,
              transform: [{ rotate: `${-135 + rightDeg}deg` }],
            }}
          />
        </View>
      ) : null}

      {ratio > 0.5 ? (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: RING_HALF,
            height: RING_SIZE,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: RING_SIZE,
              height: RING_SIZE,
              borderRadius: radiusFull,
              borderWidth: strokeWidth,
              borderColor: "transparent",
              borderBottomColor: color,
              borderLeftColor: color,
              transform: [{ rotate: `${-135 + leftDeg}deg` }],
            }}
          />
        </View>
      ) : null}
    </View>
  );
};

export default EncumbranceRing;
