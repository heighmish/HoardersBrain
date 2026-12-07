import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { stepIntText } from "@/utils/numbers";
import type { AccessibilityState } from "react-native";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";

interface NumericInputProps extends TextInputProps {
  buttonIncrement: () => void;
  buttonDecrement: () => void;
  compact?: boolean;
  active?: boolean;
  decrementDisabled?: boolean;
  decrementTestID?: string;
  incrementTestID?: string;
  decrementAccessibilityLabel?: string;
  incrementAccessibilityLabel?: string;
  /** Field name used to derive the input and stepper accessibility labels. */
  label?: string;
}

interface StepButtonProps {
  accessibilityLabel: string;
  accessibilityState?: AccessibilityState;
  testID: string;
  onPress: (() => void) | undefined;
  compact: boolean;
  cornerRadius: number;
  side: "left" | "right";
  disabled?: boolean;
}

/** Shared +/- stepper button; the disabled state stays mounted and absorbs taps. */
const StepButton = ({
  accessibilityLabel,
  accessibilityState,
  testID,
  onPress,
  compact,
  cornerRadius,
  side,
  disabled = false,
}: StepButtonProps) => {
  const theme = useTheme();
  const isLeft = side === "left";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      testID={testID}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.numberButton,
        {
          paddingVertical: compact ? 0 : spacing.xs,
        },
        isLeft
          ? {
              borderTopLeftRadius: cornerRadius,
              borderBottomLeftRadius: cornerRadius,
            }
          : {
              borderTopRightRadius: cornerRadius,
              borderBottomRightRadius: cornerRadius,
            },
        disabled
          ? { opacity: theme.opacity.disabled }
          : pressed && { opacity: theme.opacity.pressed },
      ]}
    >
      <Text
        style={[
          styles.numberButtonText,
          compact ? theme.type.subhead : theme.type.headline,
          {
            color: disabled ? theme.colors.textMuted : theme.colors.accent,
            fontWeight: "600",
          },
        ]}
      >
        {isLeft ? "-" : "+"}
      </Text>
    </Pressable>
  );
};

const NumericInput: React.FC<NumericInputProps> = ({
  buttonIncrement,
  buttonDecrement,
  compact = false,
  active = false,
  decrementDisabled = false,
  decrementTestID = "numeric-decrement",
  incrementTestID = "numeric-increment",
  decrementAccessibilityLabel,
  incrementAccessibilityLabel,
  label,
  ...props
}) => {
  const theme = useTheme();
  const cornerRadius = compact ? radius.sm : radius.md;
  const borderColor = active ? theme.colors.accent : theme.colors.borderControl;

  const resolvedDecrementLabel =
    decrementAccessibilityLabel ??
    (label !== undefined ? `Decrease ${label}` : "Decrement");
  const resolvedIncrementLabel =
    incrementAccessibilityLabel ??
    (label !== undefined ? `Increase ${label}` : "Increment");

  return (
    <View
      style={[
        styles.group,
        {
          borderColor,
          borderRadius: cornerRadius,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <StepButton
        accessibilityLabel={resolvedDecrementLabel}
        accessibilityState={{ disabled: decrementDisabled }}
        testID={decrementTestID}
        // Keep the Pressable mounted and absorbing taps when at 0 so repeated
        // decrements never fall through to an underlying row.
        onPress={decrementDisabled ? undefined : buttonDecrement}
        compact={compact}
        cornerRadius={cornerRadius}
        side="left"
        disabled={decrementDisabled}
      />
      <TextInput
        accessibilityLabel={props.accessibilityLabel ?? label}
        style={[
          styles.numberField,
          {
            borderColor,
            color:
              compact && !active ? theme.colors.textMuted : theme.colors.text,
          },
          compact ? theme.type.caption : theme.type.body,
          compact && {
            paddingVertical: 0,
            fontWeight: active ? "600" : "400",
            fontVariant: ["tabular-nums"],
            includeFontPadding: false,
          },
        ]}
        keyboardType="numeric"
        placeholderTextColor={theme.colors.textMuted}
        {...props}
      />
      <StepButton
        accessibilityLabel={resolvedIncrementLabel}
        testID={incrementTestID}
        onPress={buttonIncrement}
        compact={compact}
        cornerRadius={cornerRadius}
        side="right"
      />
    </View>
  );
};

interface BoundedIntStepperProps {
  label: string;
  value: string;
  max: number;
  onChange: (text: string) => void;
  testID?: string;
}

/** Integer stepper clamped to [1, max] for stack and quantity fields. */
export const BoundedIntStepper = ({
  label,
  value,
  max,
  onChange,
  testID,
}: BoundedIntStepperProps) => {
  const parsed = Number.parseInt(value, 10);
  const atMin = Number.isFinite(parsed) && parsed <= 1;

  return (
    <NumericInput
      keyboardType="number-pad"
      label={label}
      value={value}
      testID={testID}
      onChangeText={onChange}
      decrementDisabled={atMin}
      buttonDecrement={() => onChange(stepIntText(value, -1, { min: 1, max }))}
      buttonIncrement={() => onChange(stepIntText(value, 1, { min: 1, max }))}
    />
  );
};

const styles = StyleSheet.create({
  group: {
    flexDirection: "row",
    // Off-grid floor keeps 200% Dynamic Type from clipping the value.
    minWidth: 116,
    borderWidth: layout.hairline,
  },
  numberButton: {
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
    minHeight: layout.touchMin,
  },
  numberButtonText: {
    textAlign: "center",
  },
  numberField: {
    textAlign: "center",
    flex: 2,
    borderLeftWidth: layout.hairline,
    borderRightWidth: layout.hairline,
  },
});

export default NumericInput;
