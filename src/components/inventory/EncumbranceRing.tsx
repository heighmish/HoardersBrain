import { radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import React from "react";
import { StyleSheet, View } from "react-native";

const RING_SIZE = 38; // Radial load gauge diameter sized to fit beside 2-line metrics
const RING_HALF = RING_SIZE / 2;

interface HalfArcProps {
  side: "left" | "right";
  deg: number;
  color: string;
}

const HalfArc: React.FC<HalfArcProps> = ({ side, deg, color }) => {
  const isRight = side === "right";

  return (
    <View
      style={[
        styles.halfClip,
        isRight ? styles.halfClipRight : styles.halfClipLeft,
      ]}
    >
      <View
        style={[
          styles.arc,
          isRight ? styles.arcRight : styles.arcLeft,
          isRight
            ? { borderTopColor: color, borderRightColor: color }
            : { borderBottomColor: color, borderLeftColor: color },
          { transform: [{ rotate: `${-135 + deg}deg` }] },
        ]}
      />
    </View>
  );
};

interface EncumbranceRingProps {
  ratio: number;
  color: string;
}

const EncumbranceRing: React.FC<EncumbranceRingProps> = ({ ratio, color }) => {
  const theme = useTheme();

  const rightDeg = Math.min(ratio, 0.5) * 360;
  const leftDeg = Math.max(0, ratio - 0.5) * 360;

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.ring}
    >
      <View
        style={[
          styles.track,
          { borderColor: ratio >= 1 ? color : theme.colors.border },
        ]}
      />

      {ratio > 0 && ratio < 1 ? (
        <HalfArc side="right" deg={rightDeg} color={color} />
      ) : null}

      {ratio > 0.5 && ratio < 1 ? (
        <HalfArc side="left" deg={leftDeg} color={color} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
    position: "relative",
    flexShrink: 0,
  },
  track: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: radius.full,
    borderWidth: spacing.xs,
  },
  halfClip: {
    position: "absolute",
    top: 0,
    width: RING_HALF,
    height: RING_SIZE,
    overflow: "hidden",
  },
  halfClipRight: {
    right: 0,
  },
  halfClipLeft: {
    left: 0,
  },
  arc: {
    position: "absolute",
    top: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: radius.full,
    borderWidth: spacing.xs,
    borderColor: "transparent",
  },
  arcRight: {
    right: 0,
  },
  arcLeft: {
    left: 0,
  },
});

export default EncumbranceRing;
