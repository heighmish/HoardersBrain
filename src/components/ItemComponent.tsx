import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { InventoryGridRow } from "@/components/inventory/InventoryGrid";
import {
  INVENTORY_COLUMNS,
  INVENTORY_COLUMNS_BY_KEY,
  InventoryMetricColumnKey,
  isColumnVisible,
} from "@/constants/inventoryColumns";
import { resolveRarityToken } from "@/constants/rarity";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { consumeOneFromItem } from "@/db/repositories";
import { Item, RarityDefinition, Tag } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLayout } from "@/hooks/useLayout";
import {
  InventoryDisplayPrefs,
  useInventoryDisplay,
} from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { formatInventoryMetricValue } from "@/utils/inventoryColumnMetrics";
import { router } from "expo-router";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";

const MAX_INLINE_TAGS = 2;

const buildItemRowMeta = (
  item: Item,
  rarity: RarityDefinition | null,
  prefs: InventoryDisplayPrefs,
  totalWeight: string,
  valueLabel: string,
  visibleTags: readonly Tag[],
  containerName?: string,
): { compactMeta: string; spokenSummary: string } => {
  const hasValue = item.value !== null && item.value_currency !== null;
  const compactParts: string[] = [];
  const spokenParts: string[] = [];

  if (rarity !== null) {
    spokenParts.push(rarity.name);
  }
  if (prefs.showQuantity) {
    compactParts.push(`Qty ${item.quantity}`);
    spokenParts.push(`Quantity ${item.quantity}`);
  }
  if (prefs.showWeight) {
    compactParts.push(`Weight ${totalWeight}`);
    spokenParts.push(`Weight ${totalWeight}`);
  }
  if (prefs.showValue && hasValue) {
    compactParts.push(valueLabel);
    spokenParts.push(`Value ${valueLabel}`);
  }
  if (containerName !== undefined) {
    spokenParts.push(`In ${containerName}`);
  }
  if (visibleTags.length > 0) {
    spokenParts.push(`Tags ${visibleTags.map((tag) => tag.name).join(", ")}`);
  }

  return {
    compactMeta: compactParts.join(" · "),
    spokenSummary: spokenParts.join(", "),
  };
};

interface ItemProps {
  item: Item;
  rarity?: RarityDefinition | null;
  tags?: readonly Tag[];
  isLast?: boolean;
  containerName?: string;
}

const ItemComponent: React.FC<ItemProps> = ({
  item,
  rarity = null,
  tags = [],
  isLast = false,
  containerName,
}) => {
  const theme = useTheme();
  const db = useDatabase();
  const { prefs } = useInventoryDisplay();
  const { shouldStack } = useLayout();
  const inlineMetrics = !shouldStack;
  const quickUse = useAsyncAction();

  const hasRarityAccent = prefs.showRarity && rarity !== null;
  const isUsable = prefs.showQuickUse && tags.some((tag) => tag.is_usable);
  const visibleTags = prefs.showTags ? tags.slice(0, MAX_INLINE_TAGS) : [];
  const valueLabel = formatInventoryMetricValue("value", item);
  const totalWeight = formatInventoryMetricValue("weight", item);

  const { compactMeta, spokenSummary } = buildItemRowMeta(
    item,
    rarity,
    prefs,
    totalWeight,
    valueLabel,
    visibleTags,
    containerName,
  );

  const metricCells: Record<
    InventoryMetricColumnKey,
    { muted: boolean; value: string | number }
  > = {
    quantity: {
      muted: false,
      value: formatInventoryMetricValue("quantity", item),
    },
    weight: { muted: true, value: totalWeight },
    value: { muted: true, value: valueLabel },
  };

  const visibleColumns = inlineMetrics
    ? INVENTORY_COLUMNS.filter((column) => isColumnVisible(column, prefs))
    : [INVENTORY_COLUMNS_BY_KEY.name];

  const openDetail = () => {
    router.push({
      pathname: "/ItemDetail",
      params: { itemId: item.item_id },
    });
  };

  // Expose item.name as the exact accessibilityLabel so Maestro text selectors
  // keep matching while accessibilityValue delivers the full spoken summary.
  const rowA11yProps = {
    accessibilityRole: "button" as const,
    accessibilityLabel: item.name,
    accessibilityValue:
      spokenSummary.length > 0 ? { text: spokenSummary } : undefined,
    testID: `item-row-${item.item_id}`,
  };

  const nameContent = (
    <View style={styles.nameCell}>
      <ThemedText
        variant="subhead"
        numberOfLines={3}
        style={{ color: theme.colors.text }}
      >
        {item.name}
      </ThemedText>
      {!inlineMetrics && compactMeta.length > 0 ? (
        <ThemedText variant="caption" tabularNums>
          {compactMeta}
        </ThemedText>
      ) : null}
      {containerName !== undefined || visibleTags.length > 0 ? (
        <View style={styles.metaRow}>
          {containerName !== undefined ? (
            <ThemedText
              variant="caption"
              numberOfLines={1}
              style={[styles.containerName, { color: theme.colors.accent }]}
            >
              {containerName}
            </ThemedText>
          ) : null}
          {visibleTags.map((tag) => (
            <View
              key={`row-tag-${item.item_id}-${tag.tag_id}`}
              style={[
                styles.tagChip,
                { backgroundColor: theme.colors.background },
              ]}
            >
              <ThemedText variant="caption" numberOfLines={1}>
                {tag.name}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  const renderMetricCell = (columnKey: InventoryMetricColumnKey) => {
    const cell = metricCells[columnKey];
    const text = (
      <ThemedText
        variant="subhead"
        tabularNums
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={[
          styles.metricText,
          { color: cell.muted ? theme.colors.textMuted : theme.colors.text },
        ]}
      >
        {cell.value}
      </ThemedText>
    );

    if (!isUsable) {
      return text;
    }

    // Usable rows split the row Pressable so -1 is a sibling button; keep
    // metric cells tappable for sighted users without duplicate AT stops.
    return (
      <Pressable
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        onPress={openDetail}
      >
        {text}
      </Pressable>
    );
  };

  const grid = (
    <InventoryGridRow
      columns={visibleColumns}
      style={isUsable ? styles.rowBody : undefined}
      renderColumn={(column) => {
        if (column.key !== "name") {
          return renderMetricCell(column.key);
        }
        if (!isUsable) {
          return nameContent;
        }
        return (
          <View style={styles.nameColumnWithAction}>
            <Pressable
              {...rowA11yProps}
              hitSlop={{ top: 8, bottom: 8 }}
              onPress={openDetail}
              style={({ pressed }) => [
                styles.namePress,
                pressed && { opacity: theme.opacity.pressed },
              ]}
            >
              {nameContent}
            </Pressable>
            <View style={styles.trailing}>
              <RowActionPill
                label="-1"
                accessibilityLabel={`Use one ${item.name}`}
                disabled={quickUse.submitting}
                tabularNums
                onPress={() => {
                  void quickUse.run(async () => {
                    await consumeOneFromItem(db, item.item_id);
                    AccessibilityInfo.announceForAccessibility(
                      `Used one ${item.name}`,
                    );
                  }, "Failed to use item.");
                }}
                testID={`item-quick-use-${item.item_id}`}
              />
            </View>
          </View>
        );
      }}
    />
  );

  return (
    <View
      style={[
        styles.row,
        { borderColor: theme.colors.border },
        isLast && styles.rowLast,
      ]}
    >
      {hasRarityAccent && rarity !== null ? (
        <View
          style={[
            styles.rarityBar,
            {
              backgroundColor: resolveRarityToken(
                rarity.color,
                theme.resolvedMode,
                theme.colors,
              ).color,
            },
          ]}
        />
      ) : null}
      {isUsable ? (
        grid
      ) : (
        <Pressable
          {...rowA11yProps}
          onPress={openDetail}
          style={({ pressed }) => [
            styles.rowBody,
            pressed && { opacity: theme.opacity.pressed },
          ]}
        >
          {grid}
        </Pressable>
      )}
      <InlineError message={quickUse.error} style={styles.errorText} />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    position: "relative",
    borderBottomWidth: layout.hairline,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowBody: {
    justifyContent: "center",
    paddingVertical: spacing.sm,
    minHeight: layout.touchMin,
  },
  nameColumnWithAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  namePress: {
    flex: 1,
    justifyContent: "center",
  },
  rarityBar: {
    position: "absolute",
    left: -10, // Hangs in the card's 16px left padding so item names stay flush-left
    top: spacing.sm,
    bottom: spacing.sm,
    width: 3,
    borderRadius: radius.full,
  },
  trailing: {
    flexShrink: 0,
    justifyContent: "center",
  },
  nameCell: {
    flex: 1,
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.xs,
  },
  containerName: {
    fontWeight: "600",
  },
  tagChip: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2, // Compact chip vertical rhythm below xs (4)
  },
  metricText: {
    textAlign: "right",
  },
  errorText: {
    paddingBottom: spacing.xs,
  },
});

export default ItemComponent;
