import { useTheme } from "@/stores/ThemeContext";
import type { ComponentRef, Ref } from "react";
import { TextInput, TextInputProps } from "react-native";

export type InputRef = ComponentRef<typeof TextInput>;

interface InputProps extends TextInputProps {
  ref?: Ref<InputRef>;
}

const Input: React.FC<InputProps> = ({ style, ...props }) => {
  const theme = useTheme();

  return (
    <TextInput
      placeholderTextColor={theme.colors.textMuted}
      {...props}
      style={[
        {
          backgroundColor: theme.colors.surface,
          color: theme.colors.text,
          borderColor: theme.colors.border,
          borderWidth: 1,
          borderRadius: theme.radius.md,
          borderCurve: "continuous",
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.md,
        },
        theme.type.body,
        style,
      ]}
    />
  );
};

export default Input;
