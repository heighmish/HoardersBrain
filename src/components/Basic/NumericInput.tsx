import { useTheme } from "@/stores/ThemeContext";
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
}

// Off-grid compact dimensions for inline row steppers (fixed width prevents
// layout shift when decrementing down to 0).
const COMPACT_STEPPER_WIDTH = 108;
const COMPACT_STEPPER_HEIGHT = 36;

const NumericInput: React.FC<NumericInputProps> = ({
  buttonIncrement,
  buttonDecrement,
  compact = false,
  active = false,
  decrementDisabled = false,
  decrementTestID = "numeric-decrement",
  incrementTestID = "numeric-increment",
  decrementAccessibilityLabel = "Decrement",
  incrementAccessibilityLabel = "Increment",
  ...props
}) => {
  const theme = useTheme();
  const radius = compact ? theme.radius.sm : theme.radius.md;
  const borderColor = active ? theme.colors.accent : theme.colors.border;

  return (
    <View
      style={[
        styles.group,
        {
          borderColor,
          borderRadius: radius,
          backgroundColor: theme.colors.surface,
        },
        compact && {
          width: COMPACT_STEPPER_WIDTH,
          height: COMPACT_STEPPER_HEIGHT,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={decrementAccessibilityLabel}
        accessibilityState={{ disabled: decrementDisabled }}
        testID={decrementTestID}
        // Keep the Pressable mounted and absorbing taps when at 0 so repeated
        // decrements never fall through to an underlying row.
        onPressIn={decrementDisabled ? undefined : buttonDecrement}
        style={({ pressed }) => [
          styles.numberButton,
          {
            minHeight: compact ? COMPACT_STEPPER_HEIGHT : theme.layout.touchMin,
            paddingVertical: compact ? 0 : theme.spacing.xs,
            borderTopLeftRadius: radius,
            borderBottomLeftRadius: radius,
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
          -
        </Text>
      </Pressable>
      <TextInput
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={incrementAccessibilityLabel}
        testID={incrementTestID}
        onPressIn={buttonIncrement}
        style={({ pressed }) => [
          styles.numberButton,
          {
            minHeight: compact ? COMPACT_STEPPER_HEIGHT : theme.layout.touchMin,
            paddingVertical: compact ? 0 : theme.spacing.xs,
            borderTopRightRadius: radius,
            borderBottomRightRadius: radius,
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

const styles = StyleSheet.create({
  group: {
    flexDirection: "row",
    borderWidth: 1,
  },
  numberButton: {
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
  },
  numberButtonText: {
    textAlign: "center",
  },
  numberField: {
    textAlign: "center",
    flex: 2,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
});

export default NumericInput;
