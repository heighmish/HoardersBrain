import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import type { GestureResponderEvent } from "react-native";
import { Pressable } from "react-native";

interface RowActionPillProps {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  hitSlop?: number;
  tabularNums?: boolean;
  testID?: string;
}

/**
 * Compact outlined pill for a single row action (quick use, restore). Callers
 * stop propagation themselves when the pill sits inside a pressable row.
 */
const RowActionPill: React.FC<RowActionPillProps> = ({
  label,
  onPress,
  accessibilityLabel,
  disabled = false,
  hitSlop,
  tabularNums = false,
  testID,
}) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      style={({ pressed }) => ({
        borderWidth: 1,
        borderColor: theme.colors.accent,
        borderRadius: theme.radius.full,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        opacity: disabled
          ? theme.opacity.disabled
          : pressed
            ? theme.opacity.pressed
            : 1,
      })}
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

export default RowActionPill;
