import { ThemeTypography } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { StyleProp, StyleSheet, Text, TextProps, TextStyle } from "react-native";

interface ThemedTextProps extends TextProps {
  variant?: keyof ThemeTypography;
  tabularNums?: boolean;
}

const ThemedText: React.FC<ThemedTextProps> = ({
  variant = "body",
  tabularNums = false,
  style,
  ...props
}) => {
  const theme = useTheme();

  return (
    <Text
      {...props}
      style={[theme.type[variant], tabularNums && styles.tabularNums, style]}
    />
  );
};

export interface InlineErrorProps {
  message: string | null | undefined;
  testID?: string;
  style?: StyleProp<TextStyle>;
}

/** Caption-sized form error announced politely to assistive technology. */
export const InlineError: React.FC<InlineErrorProps> = ({
  message,
  testID,
  style,
}) => {
  const theme = useTheme();

  if (message == null) {
    return null;
  }

  return (
    <ThemedText
      variant="caption"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
      style={[{ color: theme.colors.error }, style]}
    >
      {message}
    </ThemedText>
  );
};

const styles = StyleSheet.create({
  tabularNums: {
    fontVariant: ["tabular-nums"],
  },
});

export default ThemedText;
