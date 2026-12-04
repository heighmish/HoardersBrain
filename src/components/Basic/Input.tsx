import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import type { ComponentRef, Ref } from "react";
import { StyleSheet, TextInput, TextInputProps } from "react-native";

export type InputRef = ComponentRef<typeof TextInput>;

interface InputProps extends TextInputProps {
  ref?: Ref<InputRef>;
  variant?: "default" | "inset" | "bare";
}

const Input: React.FC<InputProps> = ({
  style,
  variant = "default",
  accessibilityLabel,
  ...props
}) => {
  const theme = useTheme();

  const variantStyle =
    variant === "bare"
      ? styles.bare
      : [
          styles.bordered,
          {
            backgroundColor:
              theme.colors[variant === "inset" ? "background" : "surface"],
            borderColor: theme.colors.borderControl,
          },
        ];

  return (
    <TextInput
      placeholderTextColor={theme.colors.textMuted}
      {...props}
      accessibilityLabel={accessibilityLabel ?? props.placeholder}
      style={[
        styles.input,
        { color: theme.colors.text },
        variantStyle,
        theme.type.body,
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    borderRadius: radius.md,
    borderCurve: "continuous",
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  bordered: {
    borderWidth: layout.hairline,
    minHeight: layout.touchMin,
  },
  bare: {
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
});

export default Input;
