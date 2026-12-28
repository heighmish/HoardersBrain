import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { Pressable, StyleSheet, View } from "react-native";

interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  testID?: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  testIdPrefix?: string;
  /** `inset` for controls placed on surface-colored sheets or cards. */
  variant?: "default" | "inset";
}

/**
 * Single-select segmented control with radio-group semantics for 2–6 mutually
 * exclusive modes or units.
 */
function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testIdPrefix,
  variant = "default",
}: SegmentedControlProps<T>) {
  const theme = useTheme();
  const trackBg = theme.colors[variant === "inset" ? "background" : "surface"];

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          backgroundColor: trackBg,
          borderColor: theme.colors.borderControl,
        },
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const testID =
          option.testID ??
          (testIdPrefix !== undefined
            ? `${testIdPrefix}-${option.value}`
            : undefined);

        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            testID={testID}
            style={({ pressed }) => [
              styles.segment,
              selected && { backgroundColor: theme.colors.accent },
              pressed && { opacity: theme.opacity.pressed },
            ]}
          >
            <ThemedText
              variant="subhead"
              tone={selected ? "accentText" : "default"}
              emphasis="semibold"
              numberOfLines={1}
              style={styles.label}
            >
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    alignItems: "stretch",
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
    // 2 is off-grid: recessed inner bezel inside the segmented track.
    padding: 2,
    gap: 2,
  },
  segment: {
    flex: 1,
    minHeight: layout.touchMin - spacing.xs,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    borderCurve: "continuous",
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  label: {
    textAlign: "center",
  },
});

export default SegmentedControl;
