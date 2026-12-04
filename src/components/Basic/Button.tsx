import { ThemeColors, layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from "react-native";

type ButtonVariant =
  "primary" | "secondary" | "destructive" | "destructiveOutline";
type ButtonSize = "sm" | "md";

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  testID?: string;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const buildVariantStyles = (
  colors: ThemeColors,
  variant: ButtonVariant,
): {
  backgroundColor: string;
  borderColor?: string;
  borderWidth?: number;
  textColor: string;
} => {
  switch (variant) {
    case "primary":
      return { backgroundColor: colors.accent, textColor: colors.accentText };
    case "destructive":
      return {
        backgroundColor: colors.error,
        textColor: colors.accentText,
      };
    case "destructiveOutline":
      return {
        backgroundColor: colors.surface,
        borderColor: colors.error,
        borderWidth: layout.hairline,
        textColor: colors.error,
      };
    default:
      return {
        backgroundColor: colors.surface,
        borderColor: colors.borderControl,
        borderWidth: layout.hairline,
        textColor: colors.text,
      };
  }
};

const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = "primary",
  size = "md",
  testID,
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  accessibilityLabel,
  accessibilityHint,
}) => {
  const theme = useTheme();
  const variantStyles = buildVariantStyles(theme.colors, variant);

  const sizeStyles =
    size === "md"
      ? {
          minHeight: layout.controlMd,
          paddingHorizontal: spacing.lg,
          type: theme.type.headline,
        }
      : {
          minHeight: layout.controlSm,
          paddingHorizontal: spacing.md,
          type: { ...theme.type.subhead, fontWeight: "600" as const },
        };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      // 36pt sm control + 6pt slop on each side clears the 48dp touch target.
      hitSlop={size === "sm" ? 6 : undefined}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: variantStyles.backgroundColor,
          borderColor: variantStyles.borderColor,
          borderWidth: variantStyles.borderWidth ?? 0,
          alignSelf: fullWidth ? "stretch" : "flex-start",
          opacity: disabled
            ? theme.opacity.disabled
            : pressed
              ? theme.opacity.pressed
              : 1,
          minHeight: sizeStyles.minHeight,
          paddingHorizontal: sizeStyles.paddingHorizontal,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variantStyles.textColor} />
      ) : (
        <Text style={[sizeStyles.type, { color: variantStyles.textColor }]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    paddingVertical: spacing.xs,
  },
});

export default Button;
