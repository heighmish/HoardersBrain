import ThemedText from "@/components/Basic/ThemedText";
import { getRarityToken } from "@/constants/rarity";
import { layout, radius, spacing } from "@/constants/theme";
import type { ItemTemplate } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import { formatWeight } from "@/utils/encumbrance";
import { AntDesign } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

interface LibraryTemplateRowProps {
  template: ItemTemplate;
  onPress: () => void;
  showWeight?: boolean;
  /** Trailing navigation chevron for rows that push a detail screen. */
  showChevron?: boolean;
  trailing?: ReactNode;
  testID?: string;
}

const LibraryTemplateRow: React.FC<LibraryTemplateRowProps> = ({
  template,
  onPress,
  showWeight = true,
  showChevron = false,
  trailing,
  testID,
}) => {
  const theme = useTheme();
  const metadata = [
    showWeight ? `Weight ${formatWeight(template.weight)}` : "",
    template.value !== null && template.value_currency !== null
      ? `${template.value} ${template.value_currency}`
      : "",
  ]
    .filter((part) => part.length > 0)
    .join(" · ");
  const subtitle = [metadata, template.default_tags.join(", ")]
    .filter((part) => part.length > 0)
    .join(" · ");
  // Rarity leads the spoken label so it is never conveyed by the accent bar alone.
  const accessibilityLabel = [
    template.name,
    template.rarity !== "Common" ? template.rarity : "",
    metadata,
    template.default_tags.join(", "),
  ]
    .filter((part) => part.length > 0)
    .join(", ");

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        onPress={onPress}
        style={({ pressed }) => [
          styles.press,
          { opacity: pressed ? theme.opacity.pressed : 1 },
        ]}
      >
        {template.rarity !== "Common" ? (
          <View
            style={[
              styles.rarityBar,
              {
                backgroundColor: getRarityToken(
                  template.rarity,
                  theme.resolvedMode,
                ).color,
              },
            ]}
          />
        ) : null}
        <View style={styles.textBlock}>
          <ThemedText variant="body" numberOfLines={3}>
            {template.name}
          </ThemedText>
          {subtitle.length > 0 ? (
            <ThemedText variant="footnote" tabularNums>
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {showChevron ? (
          <AntDesign
            name="right"
            size={layout.icon.xs}
            color={theme.colors.textMuted}
            importantForAccessibility="no"
            accessibilityElementsHidden
          />
        ) : null}
      </Pressable>
      {trailing != null ? (
        <View style={styles.trailing}>{trailing}</View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: spacing.md,
    gap: spacing.sm,
  },
  press: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
    minHeight: layout.rowMin,
    paddingLeft: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  rarityBar: {
    position: "absolute",
    // Sits inside the 16px left padding so template names stay flush-left.
    left: 6,
    top: spacing.sm,
    bottom: spacing.sm,
    width: layout.rarityBar,
    borderRadius: radius.full,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  trailing: {
    flexShrink: 0,
  },
});

export default LibraryTemplateRow;
