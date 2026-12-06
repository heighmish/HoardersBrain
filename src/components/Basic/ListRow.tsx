import ThemedText from "@/components/Basic/ThemedText";
import { layout, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

interface ListRowProps {
  title: string;
  /** Rendered inline after the title, e.g. a muted abbreviation. */
  titleAccessory?: ReactNode;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  showChevron?: boolean;
  selected?: boolean;
  destructive?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityRole?: "button" | "radio";
  testID?: string;
}

/**
 * Standard interactive or static list row inside a card or sheet.
 * Renders a trailing checkmark automatically when `selected` is true.
 */
const ListRow = ({
  title,
  titleAccessory,
  subtitle,
  leading,
  trailing,
  showChevron = false,
  selected = false,
  destructive = false,
  onPress,
  accessibilityLabel,
  accessibilityRole = "button",
  testID,
}: ListRowProps) => {
  const theme = useTheme();
  const titleColor = destructive
    ? theme.colors.error
    : selected
      ? theme.colors.accent
      : theme.colors.text;

  const content = (
    <>
      {leading !== undefined ? (
        <View style={styles.accessory}>{leading}</View>
      ) : null}
      <View style={styles.textBlock}>
        <View style={styles.titleRow}>
          <ThemedText
            variant="body"
            numberOfLines={1}
            style={[
              styles.titleText,
              { color: titleColor },
              (selected || destructive) && styles.emphasized,
            ]}
          >
            {title}
          </ThemedText>
          {titleAccessory}
        </View>
        {subtitle !== undefined ? (
          <ThemedText variant="caption" numberOfLines={2}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {trailing !== undefined ? (
        <View style={styles.accessory}>{trailing}</View>
      ) : null}
      {selected ? (
        <AntDesign
          name="check"
          size={layout.icon.md}
          color={theme.colors.accent}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
      ) : null}
      {showChevron ? (
        <AntDesign
          name="right"
          size={layout.icon.xs}
          color={theme.colors.textMuted}
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
      ) : null}
    </>
  );

  if (onPress === undefined) {
    return (
      <View style={styles.row} testID={testID}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected ? { selected: true } : undefined}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed && { opacity: theme.opacity.pressed },
      ]}
    >
      {content}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: layout.rowMin,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  accessory: {
    flexShrink: 0,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  titleText: {
    flexShrink: 1,
  },
  emphasized: {
    fontWeight: "600",
  },
});

export default ListRow;
