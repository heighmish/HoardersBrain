import { layout, radius, spacing } from "@/constants/theme";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";

const COMPACT_MAX_WIDTH = 160; // Keeps a long tag name from crowding search text

interface ChipProps {
  label: string;
  selected?: boolean;
  /** Active filter pill with a trailing close icon. */
  removable?: boolean;
  /** Tighter vertical rhythm for pills that live inside the search field. */
  compact?: boolean;
  elevated?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * Pill used for both selectable tag filters and removable active filters.
 * Selected and removable chips share the accent fill.
 */
const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  removable = false,
  compact = false,
  elevated = false,
  onPress,
  accessibilityLabel,
  testID,
}) => {
  const theme = useTheme();
  const active = removable || selected;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={
        removable ? undefined : { selected: Boolean(selected) }
      }
      hitSlop={compact ? 12 : 8}
      onPress={onPress}
      testID={testID}
      style={{
        maxWidth: compact ? COMPACT_MAX_WIDTH : undefined,
        // Keep an opaque backing under pressed opacity so whatever sits behind
        // the chip never bleeds through during a tap: compact chips sit in the
        // surface-colored search pill, floating chips over the screen canvas.
        backgroundColor: compact
          ? theme.colors.surface
          : theme.colors.background,
        borderRadius: radius.full,
        boxShadow: elevated ? theme.shadows.card : undefined,
      }}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.content,
            {
              backgroundColor: active
                ? theme.colors.accent
                : theme.colors.surface,
              borderColor: active
                ? theme.colors.accent
                : theme.colors.borderControl,
              // Removable pills are accent-filled, so a border would only add size.
              borderWidth: removable ? 0 : layout.hairline,
              paddingHorizontal: removable ? spacing.sm : spacing.md,
              // 2 is off-grid: a compact active chip must not grow the search pill.
              paddingVertical: compact ? 2 : spacing.xs,
              opacity: pressed ? theme.opacity.pressed : 1,
            },
          ]}
        >
          <ThemedText
            variant="caption"
            numberOfLines={compact ? 1 : undefined}
            style={{
              color: active ? theme.colors.accentText : theme.colors.text,
              fontWeight: "600",
              flexShrink: 1,
            }}
          >
            {label}
          </ThemedText>
          {removable ? (
            <AntDesign
              name="close"
              size={10}
              color={theme.colors.accentText}
              importantForAccessibility="no"
              accessibilityElementsHidden
            />
          ) : null}
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderRadius: radius.full,
  },
});

export default Chip;
