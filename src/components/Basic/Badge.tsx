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
          emphasis="semibold"
          style={{
            color: isFilled
              ? (textColor ?? theme.colors.accentText)
              : theme.colors.text,
          }}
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

interface ChipRadioGroupOption<T extends string | number> {
  value: T;
  label: string;
  color?: string;
  textColor?: string;
  testID?: string;
}

interface ChipRadioGroupProps<T extends string | number> {
  options: readonly ChipRadioGroupOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  testIdPrefix?: string;
}

/** Single-select chip row with radio-group semantics. */
export function ChipRadioGroup<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testIdPrefix,
}: ChipRadioGroupProps<T>) {
  return (
    <ChipGroup
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => (
        <BadgeChip
          key={String(option.value)}
          accessibilityRole="radio"
          label={option.label}
          selected={option.value === value}
          color={option.color}
          textColor={option.textColor}
          testID={
            option.testID ??
            (testIdPrefix !== undefined
              ? `${testIdPrefix}-${option.value}`
              : undefined)
          }
          onPress={() => onChange(option.value)}
        />
      ))}
    </ChipGroup>
  );
}

interface StaticBadgeProps {
  label: string;
  variant?: "accent" | "subtle";
}

/** Non-interactive status or tag badge pill. */
export const StaticBadge: React.FC<StaticBadgeProps> = ({
  label,
  variant = "subtle",
}) => {
  const theme = useTheme();
  const isAccent = variant === "accent";

  return (
    <View
      style={[
        isAccent ? styles.staticAccent : styles.staticSubtle,
        {
          backgroundColor: isAccent
            ? theme.colors.accent
            : theme.colors.background,
          borderColor: isAccent ? theme.colors.accent : undefined,
        },
      ]}
    >
      <ThemedText
        variant="caption"
        tone={isAccent ? "accentText" : "muted"}
        emphasis={isAccent ? "semibold" : undefined}
        numberOfLines={1}
      >
        {label}
      </ThemedText>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderWidth: layout.hairline,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  staticAccent: {
    alignSelf: "flex-start",
    borderWidth: layout.hairline,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  staticSubtle: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    borderCurve: "continuous",
    paddingHorizontal: spacing.xs,
    paddingVertical: 2, // Compact chip vertical rhythm below xs (4)
  },
  chipGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
});
