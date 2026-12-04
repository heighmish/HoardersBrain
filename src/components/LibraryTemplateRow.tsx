import ThemedText from "@/components/Basic/ThemedText";
import { rarityColors } from "@/constants/rarity";
import type { ItemTemplate } from "@/db/schema";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import { formatWeight } from "@/utils/encumbrance";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

// Off-grid 3px accent bar matching ItemComponent's rarity indicator.
const RARITY_BAR_WIDTH = 3;

interface LibraryTemplateRowProps {
  template: ItemTemplate;
  onPress: () => void;
  showWeight?: boolean;
  trailing?: ReactNode;
  testID?: string;
}

const LibraryTemplateRow: React.FC<LibraryTemplateRowProps> = ({
  template,
  onPress,
  showWeight = true,
  trailing,
  testID,
}) => {
  const theme = useTheme();
  const { isLargeText } = useLayout();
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
  const accessibilityLabel =
    subtitle.length > 0 ? `${template.name}, ${subtitle}` : template.name;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingRight: theme.spacing.md,
        gap: theme.spacing.sm,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          minHeight: theme.layout.touchMin,
          paddingLeft: theme.spacing.md,
          paddingVertical: theme.spacing.sm,
          gap: theme.spacing.sm,
          opacity: pressed ? theme.opacity.pressed : 1,
        })}
      >
        {template.rarity !== "Common" ? (
          <View
            style={{
              width: RARITY_BAR_WIDTH,
              alignSelf: "stretch",
              borderRadius: theme.radius.full,
              backgroundColor: rarityColors[template.rarity],
            }}
          />
        ) : null}
        <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.xs }}>
          <ThemedText variant="body" numberOfLines={isLargeText ? 3 : 2}>
            {template.name}
          </ThemedText>
          {subtitle.length > 0 ? (
            <ThemedText
              variant="caption"
              numberOfLines={isLargeText ? 2 : 1}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
      </Pressable>
      {trailing != null ? (
        <View style={{ flexShrink: 0 }}>{trailing}</View>
      ) : null}
    </View>
  );
};

export default LibraryTemplateRow;
