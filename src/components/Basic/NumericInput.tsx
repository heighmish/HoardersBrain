import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { stepIntText } from "@/utils/numbers";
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
  variant?: "default" | "inset";
  decrementDisabled?: boolean;
  decrementTestID?: string;
  incrementTestID?: string;
  decrementAccessibilityLabel?: string;
  incrementAccessibilityLabel?: string;
  /** Field name used to derive the input and stepper accessibility labels. */
  label?: string;
}

const NumericInput: React.FC<NumericInputProps> = ({
  buttonIncrement,
  buttonDecrement,
  compact = false,
  active = false,
  variant = "default",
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
  const surfaceColor =
    theme.colors[variant === "inset" ? "background" : "surface"];
  const { lineHeight: _compactLh, ...compactType } = theme.type.caption;
  const { lineHeight: _bodyLh, ...bodyType } = theme.type.body;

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
          backgroundColor: surfaceColor,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resolvedDecrementLabel}
        accessibilityState={{ disabled: decrementDisabled }}
        testID={decrementTestID}
        hitSlop={4}
        // Keep the Pressable mounted and absorbing taps when at 0 so repeated
        // decrements never fall through to an underlying row.
        onPress={decrementDisabled ? undefined : buttonDecrement}
        style={({ pressed }) => [
          styles.numberButton,
          { paddingVertical: compact ? 0 : spacing.xs },
          {
            borderTopLeftRadius: cornerRadius,
            borderBottomLeftRadius: cornerRadius,
          },
          decrementDisabled
            ? { opacity: theme.opacity.disabled }
            : pressed && { opacity: theme.opacity.pressed },
        ]}
      >
        <Text
          style={[
            styles.numberButtonText,
            compact ? theme.type.subhead : theme.type.headline,
            {
              color: decrementDisabled
                ? theme.colors.textMuted
                : theme.colors.accent,
              fontWeight: "600",
            },
          ]}
        >
          −
        </Text>
      </Pressable>
      <TextInput
        accessibilityLabel={props.accessibilityLabel ?? label}
        style={[
          styles.numberField,
          {
            borderColor,
            color:
              compact && !active ? theme.colors.textMuted : theme.colors.text,
          },
          compact ? compactType : bodyType,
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resolvedIncrementLabel}
        testID={incrementTestID}
        hitSlop={4}
        onPress={buttonIncrement}
        style={({ pressed }) => [
          styles.numberButton,
          { paddingVertical: compact ? 0 : spacing.xs },
          {
            borderTopRightRadius: cornerRadius,
            borderBottomRightRadius: cornerRadius,
          },
          pressed && { opacity: theme.opacity.pressed },
        ]}
      >
        <Text
          style={[
            styles.numberButtonText,
            compact ? theme.type.subhead : theme.type.headline,
            { color: theme.colors.accent, fontWeight: "600" },
          ]}
        >
          +
        </Text>
      </Pressable>
    </View>
  );
};

interface BoundedIntStepperProps {
  label: string;
  value: string;
  max: number;
  variant?: "default" | "inset";
  onChange: (text: string) => void;
  testID?: string;
}

/** Integer stepper clamped to [1, max] for stack and quantity fields. */
export const BoundedIntStepper = ({
  label,
  value,
  max,
  variant,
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
      variant={variant}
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
    borderCurve: "continuous",
  },
  numberButton: {
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
    minHeight: layout.touchMin,
    borderCurve: "continuous",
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
