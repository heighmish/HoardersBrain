import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import type { ComponentRef, Ref } from "react";
import { useState } from "react";
import { StyleSheet, TextInput, TextInputProps } from "react-native";

export type InputRef = ComponentRef<typeof TextInput>;

interface InputProps extends TextInputProps {
  ref?: Ref<InputRef>;
  variant?: "default" | "inset" | "bare";
  textVariant?: "body" | "title";
}

const Input: React.FC<InputProps> = ({
  style,
  variant = "default",
  textVariant = "body",
  accessibilityLabel,
  onFocus,
  onBlur,
  ...props
}) => {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  // Strip lineHeight on single-line inputs so vertical centering stays exact on iOS/Android.
  const baseType = theme.type[textVariant];
  const { lineHeight: _singleLineHeight, ...singleLineType } = baseType;
  const textStyle = props.multiline ? baseType : singleLineType;

  const borderColor = focused
    ? theme.colors.accent
    : theme.colors.borderControl;

  const variantStyle =
    variant === "bare"
      ? styles.bare
      : [
          styles.bordered,
          {
            backgroundColor:
              theme.colors[variant === "inset" ? "background" : "surface"],
            borderColor,
          },
        ];

  return (
    <TextInput
      placeholderTextColor={theme.colors.textMuted}
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      accessibilityLabel={accessibilityLabel ?? props.placeholder}
      style={[
        styles.input,
        { color: theme.colors.text },
        variantStyle,
        textStyle,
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
