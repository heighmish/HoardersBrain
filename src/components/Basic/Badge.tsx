import { readableTextColor } from "@/constants/theme";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { Pressable, View } from "react-native";

type BadgeTone = "success" | "warning" | "error";

interface BadgeProps {
  text: string;
  tone?: BadgeTone;
  color?: string;
  filled?: boolean;
  testID?: string;
}

const Badge: React.FC<BadgeProps> = ({
  text,
  tone,
  color,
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
          color: filled ? readableTextColor(fillColor) : theme.colors.text,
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
  tone?: BadgeTone;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * Selectable badge rendered as a button. `selected` doubles as the default
 * fill state so pickers only describe selection once.
 */
export const BadgeChip: React.FC<BadgeChipProps> = ({
  label,
  onPress,
  selected,
  filled,
  color,
  tone,
  testID,
  accessibilityLabel,
}) => {
  const theme = useTheme();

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
        color={color}
        tone={tone}
        filled={filled ?? selected ?? true}
      />
    </Pressable>
  );
};
