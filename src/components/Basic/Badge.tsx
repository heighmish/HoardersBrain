import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { Pressable, View } from "react-native";

type BadgeTone = "success" | "warning" | "error";

interface BadgeProps {
  text: string;
  tone?: BadgeTone;
  color?: string;
  textColor?: string;
  filled?: boolean;
  testID?: string;
}

const Badge: React.FC<BadgeProps> = ({
  text,
  tone,
  color,
  textColor,
  filled = true,
  testID,
}) => {
  const theme = useTheme();
  const fillColor =
    tone !== undefined
      ? theme.colors[tone]
      : (color ?? theme.colors.accent);

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: filled ? fillColor : "transparent",
        borderColor: fillColor,
        borderWidth: 1,
        borderRadius: theme.radius.full,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
        alignSelf: "flex-start",
      }}
    >
      <ThemedText
        variant="subhead"
        style={{
          color: filled
            ? (textColor ?? theme.colors.accentText)
            : theme.colors.text,
          fontWeight: "600",
        }}
      >
        {text}
      </ThemedText>
    </View>
  );
};

interface BadgeChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  filled?: boolean;
  color?: string;
  textColor?: string;
  tone?: BadgeTone;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * Selectable badge rendered as a button. `selected` doubles as the default
 * fill state so pickers only describe selection once. When neither `color` nor
 * `tone` is given and `selected` is defined, the color defaults to accent for
 * selected chips and border for unselected ones; pass `color` or `tone`
 * explicitly to override.
 */
export const BadgeChip: React.FC<BadgeChipProps> = ({
  label,
  onPress,
  selected,
  filled,
  color,
  textColor,
  tone,
  testID,
  accessibilityLabel,
}) => {
  const theme = useTheme();
  const resolvedColor =
    color ??
    (tone === undefined && selected !== undefined
      ? selected
        ? theme.colors.accent
        : theme.colors.border
      : undefined);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected !== undefined ? { selected } : undefined}
      testID={testID}
      style={({ pressed }) => ({
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
    >
      <Badge
        text={label}
        color={resolvedColor}
        textColor={textColor}
        tone={tone}
        filled={filled ?? selected ?? true}
      />
    </Pressable>
  );
};
