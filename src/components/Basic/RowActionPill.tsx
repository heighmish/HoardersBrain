import { layout, radius, spacing } from "@/constants/theme";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { Pressable, StyleSheet } from "react-native";

interface RowActionPillProps {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  hitSlop?: number;
  tabularNums?: boolean;
  testID?: string;
}

/**
 * Compact outlined pill for a single row action (quick use, restore). Render
 * as a sibling to the row's Pressable rather than nested inside it.
 */
const RowActionPill: React.FC<RowActionPillProps> = ({
  label,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  hitSlop = 10,
  tabularNums = false,
  testID,
}) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        {
          borderColor: theme.colors.accent,
          opacity: disabled
            ? theme.opacity.disabled
            : pressed
              ? theme.opacity.pressed
              : 1,
        },
      ]}
      testID={testID}
    >
      <ThemedText
        variant="caption"
        style={{
          color: theme.colors.accent,
          fontWeight: "600",
          fontVariant: tabularNums ? ["tabular-nums"] : undefined,
        }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pill: {
    // 28pt off-grid pill + 10pt slop clears the 48dp touch target.
    minHeight: 28,
    borderWidth: layout.hairline,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
});

export default RowActionPill;
