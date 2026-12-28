import { ThemeColors, ThemeTypography } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextProps,
  TextStyle,
} from "react-native";

type TextTone =
  | "default"
  | "muted"
  | "accent"
  | "accentText"
  | "accentSecondary"
  | "success"
  | "warning"
  | "error";

const resolveToneColor = (colors: ThemeColors, tone: TextTone): string => {
  switch (tone) {
    case "default":
      return colors.text;
    case "muted":
      return colors.textMuted;
    default:
      return colors[tone];
  }
};

interface ThemedTextProps extends TextProps {
  variant?: keyof ThemeTypography;
  tone?: TextTone;
  emphasis?: "regular" | "semibold";
  tabularNums?: boolean;
}

const ThemedText: React.FC<ThemedTextProps> = ({
  variant = "body",
  tone,
  emphasis,
  tabularNums = false,
  style,
  ...props
}) => {
  const theme = useTheme();

  return (
    <Text
      {...props}
      style={[
        theme.type[variant],
        tone !== undefined && { color: resolveToneColor(theme.colors, tone) },
        emphasis === "semibold" && styles.semibold,
        emphasis === "regular" && styles.regular,
        tabularNums && styles.tabularNums,
        style,
      ]}
    />
  );
};

interface InlineErrorProps {
  message: string | null | undefined;
  testID?: string;
  style?: StyleProp<TextStyle>;
}

/** Footnote-sized form error announced politely to assistive technology. */
export const InlineError: React.FC<InlineErrorProps> = ({
  message,
  testID,
  style,
}) => {
  if (message == null) {
    return null;
  }

  return (
    <ThemedText
      variant="footnote"
      tone="error"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
      style={style}
    >
      {message}
    </ThemedText>
  );
};

const styles = StyleSheet.create({
  semibold: {
    fontWeight: "600",
  },
  regular: {
    fontWeight: "400",
  },
  tabularNums: {
    fontVariant: ["tabular-nums"],
  },
});

export default ThemedText;
