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
  accessibilityHint?: string;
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
  accessibilityHint,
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
      accessibilityHint={accessibilityHint}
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
  onClear?: () => void;
  accessibilityLabel?: string;
  testIdPrefix?: string;
}

/** Single-select chip row with radio-group semantics. */
export function ChipRadioGroup<T extends string | number>({
  options,
  value,
  onChange,
  onClear,
  accessibilityLabel,
  testIdPrefix,
}: ChipRadioGroupProps<T>) {
  return (
    <ChipGroup
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <BadgeChip
            key={String(option.value)}
            accessibilityRole="radio"
            label={option.label}
            selected={isSelected}
            color={option.color}
            textColor={option.textColor}
            accessibilityHint={
              isSelected && onClear !== undefined
                ? "Double-tap to clear"
                : undefined
            }
            testID={
              option.testID ??
              (testIdPrefix !== undefined
                ? `${testIdPrefix}-${option.value}`
                : undefined)
            }
            onPress={() =>
              isSelected && onClear !== undefined
                ? onClear()
                : onChange(option.value)
            }
          />
        );
      })}
    </ChipGroup>
  );
}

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
