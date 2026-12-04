import { layout, radius, spacing } from "@/constants/theme";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import {
  AccessibilityRole,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";

interface BadgeChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  filled?: boolean;
  color?: string;
  textColor?: string;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityRole?: "button" | "radio";
}

/**
 * Selectable pill button. `selected` doubles as the default fill state so
 * pickers only describe selection once. When `color` is omitted and `selected`
 * is defined, defaults to accent (selected) or borderControl (unselected).
 */
export const BadgeChip: React.FC<BadgeChipProps> = ({
  label,
  onPress,
  selected,
  filled,
  color,
  textColor,
  testID,
  accessibilityLabel,
  accessibilityRole = "button",
}) => {
  const theme = useTheme();
  const isFilled = filled ?? selected ?? true;
  const fillColor =
    color ??
    (selected !== undefined
      ? selected
        ? theme.colors.accent
        : theme.colors.borderControl
      : theme.colors.accent);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected !== undefined ? { selected } : undefined}
      testID={testID}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={({ pressed }) =>
        pressed ? { opacity: theme.opacity.pressed } : undefined
      }
    >
      <View
        style={[
          styles.badge,
          {
            backgroundColor: isFilled ? fillColor : "transparent",
            borderColor: fillColor,
          },
        ]}
      >
        <ThemedText
          variant="subhead"
          style={[
            styles.label,
            {
              color: isFilled
                ? (textColor ?? theme.colors.accentText)
                : theme.colors.text,
            },
          ]}
        >
          {label}
        </ThemedText>
      </View>
    </Pressable>
  );
};

interface ChipGroupProps {
  children: React.ReactNode;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Wrapping row used to lay out a set of badge chips. */
export const ChipGroup: React.FC<ChipGroupProps> = ({
  children,
  accessibilityRole,
  accessibilityLabel,
  style,
}) => (
  <View
    accessibilityRole={accessibilityRole}
    accessibilityLabel={accessibilityLabel}
    style={[styles.chipGroup, style]}
  >
    {children}
  </View>
);

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderWidth: layout.hairline,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  label: {
    fontWeight: "600",
  },
  chipGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
});
