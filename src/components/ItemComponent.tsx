import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText from "@/components/Basic/ThemedText";
import {
  INVENTORY_COLUMNS,
  INVENTORY_COLUMN_BY_KEY,
  InventoryColumnDef,
  InventoryMetricColumnKey,
  isColumnVisible,
} from "@/constants/inventoryColumns";
import { rarityColors } from "@/constants/rarity";
import { useDatabase } from "@/db/DatabaseProvider";
import { useOneFromItem } from "@/db/repositories";
import { Item, Tag } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLayout } from "@/hooks/useLayout";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { formatWeight } from "@/utils/encumbrance";
import { InventorySortKey, InventorySortState } from "@/utils/inventorySort";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";

// Large text already stacks metrics into the metadata line. Compact widths
// additionally fall back once text grows past 1.15 so three numeric columns do
// not squeeze the name into an unreadable sliver.
export const useInventoryMetricLayout = (): {
  inlineMetrics: boolean;
  isLargeText: boolean;
} => {
  const { isCompactWidth, isLargeText, fontScale } = useLayout();
  const inlineMetrics = !isLargeText && !(isCompactWidth && fontScale > 1.15);
  return { inlineMetrics, isLargeText };
};

interface InventoryGridRowProps {
  columns: readonly InventoryColumnDef[];
  style?: StyleProp<ViewStyle>;
  renderColumn: (column: InventoryColumnDef) => React.ReactNode;
}

/**
 * Shared column geometry: headers and item rows pass the same descriptors here
 * so every metric cell aligns pixel-for-pixel, whether or not a row shows the
 * quick-use pill.
 */
const InventoryGridRow: React.FC<InventoryGridRowProps> = ({
  columns,
  style,
  renderColumn,
}) => {
  const theme = useTheme();

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.sm,
        },
        style,
      ]}
    >
      {columns.map((column) => (
        <View
          key={column.key}
          style={{
            flex: column.flex,
            minWidth: column.key === "name" ? 0 : column.minWidth,
          }}
        >
          {renderColumn(column)}
        </View>
      ))}
    </View>
  );
};

interface InventoryColumnHeaderRowProps {
  sort: InventorySortState | null;
  onToggleSort: (key: InventorySortKey) => void;
}

export const InventoryColumnHeaderRow: React.FC<
  InventoryColumnHeaderRowProps
> = ({ sort, onToggleSort }) => {
  const theme = useTheme();
  const { prefs } = useInventoryDisplay();
  const { inlineMetrics } = useInventoryMetricLayout();

  if (!inlineMetrics) {
    return null;
  }

  const visibleColumns = INVENTORY_COLUMNS.filter((column) =>
    isColumnVisible(column, prefs),
  );

  return (
    <InventoryGridRow
      columns={visibleColumns}
      style={{
        borderBottomWidth: theme.layout.hairline,
        borderColor: theme.colors.border,
        paddingBottom: theme.spacing.xs,
      }}
      renderColumn={(column) => {
        const isActive = sort?.key === column.key;
        const directionLabel =
          sort?.direction === "asc" ? "ascending" : "descending";

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isActive
                ? `Sort by ${column.label}, currently ${directionLabel}`
                : `Sort by ${column.label}`
            }
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
            onPress={() => onToggleSort(column.key)}
            testID={`sort-col-${column.key}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              justifyContent:
                column.align === "end" ? "flex-end" : "flex-start",
              gap: theme.spacing.xs,
              paddingVertical: theme.spacing.xs,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
          >
            <ThemedText
              variant="caption"
              numberOfLines={1}
              style={[
                {
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                  flexShrink: 1,
                },
                isActive && {
                  color: theme.colors.accent,
                  fontWeight: "600",
                },
              ]}
            >
              {column.label}
            </ThemedText>
            {isActive ? (
              <Ionicons
                name={sort?.direction === "asc" ? "arrow-up" : "arrow-down"}
                size={11}
                color={theme.colors.accent}
              />
            ) : null}
          </Pressable>
        );
      }}
    />
  );
};

const MAX_INLINE_TAGS = 2;

interface ItemProps {
  item: Item;
  tags?: readonly Tag[];
  isLast?: boolean;
  containerName?: string;
}

const ItemComponent: React.FC<ItemProps> = ({
  item,
  tags = [],
  isLast = false,
  containerName,
}) => {
  const theme = useTheme();
  const db = useDatabase();
  const { prefs } = useInventoryDisplay();
  const { inlineMetrics, isLargeText } = useInventoryMetricLayout();
  const useAction = useAsyncAction();

  const hasRarityAccent = prefs.showRarity && item.rarity !== "Common";
  const isUsable = prefs.showQuickUse && tags.some((tag) => tag.is_usable);
  const visibleTags = prefs.showTags ? tags.slice(0, MAX_INLINE_TAGS) : [];
  const valueLabel =
    item.value !== null && item.value_currency !== null
      ? `${item.value} ${item.value_currency}`
      : "—";
  const totalWeight = formatWeight(item.weight * item.quantity);

  const compactMetaParts: string[] = [];
  if (!inlineMetrics) {
    if (prefs.showQuantity) {
      compactMetaParts.push(`Qty ${item.quantity}`);
    }
    if (prefs.showWeight) {
      compactMetaParts.push(`Weight ${totalWeight}`);
    }
    if (
      prefs.showValue &&
      item.value !== null &&
      item.value_currency !== null
    ) {
      compactMetaParts.push(valueLabel);
    }
  }

  const metricCells: Record<
    InventoryMetricColumnKey,
    { muted: boolean; value: string | number }
  > = {
    quantity: { muted: false, value: item.quantity },
    weight: { muted: true, value: totalWeight },
    value: { muted: true, value: valueLabel },
  };

  const visibleColumns = inlineMetrics
    ? INVENTORY_COLUMNS.filter((column) => isColumnVisible(column, prefs))
    : [INVENTORY_COLUMN_BY_KEY.name];

  return (
    <Pressable
      accessible={false}
      onPress={() => {
        router.push({
          pathname: "/ItemDetail",
          params: { itemId: item.item_id },
        });
      }}
      style={({ pressed }) => ({
        position: "relative",
        paddingVertical: theme.spacing.sm,
        minHeight: theme.layout.touchMin,
        borderBottomWidth: isLast ? 0 : theme.layout.hairline,
        borderColor: theme.colors.border,
        opacity: pressed ? theme.opacity.pressed : 1,
      })}
      testID={`item-row-${item.item_id}`}
    >
      {hasRarityAccent ? (
        <View
          style={{
            position: "absolute",
            left: -10, // Hangs in the card's 16px left padding so item names stay flush-left
            top: theme.spacing.sm,
            bottom: theme.spacing.sm,
            width: 3,
            borderRadius: theme.radius.full,
            backgroundColor: rarityColors[item.rarity],
          }}
        />
      ) : null}
      <InventoryGridRow
        columns={visibleColumns}
        renderColumn={(column) => {
          if (column.key === "name") {
            return (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1, gap: theme.spacing.xs }}>
                  <ThemedText
                    variant="subhead"
                    numberOfLines={isLargeText ? 3 : 2}
                    style={{ color: theme.colors.text }}
                  >
                    {item.name}
                  </ThemedText>
                  {!inlineMetrics && compactMetaParts.length > 0 ? (
                    <ThemedText
                      variant="caption"
                      style={{ fontVariant: ["tabular-nums"] }}
                    >
                      {compactMetaParts.join(" · ")}
                    </ThemedText>
                  ) : null}
                  {containerName !== undefined || visibleTags.length > 0 ? (
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: theme.spacing.xs,
                      }}
                    >
                      {containerName !== undefined ? (
                        <ThemedText
                          variant="caption"
                          numberOfLines={1}
                          style={{
                            color: theme.colors.accent,
                            fontWeight: "600",
                          }}
                        >
                          {containerName}
                        </ThemedText>
                      ) : null}
                      {visibleTags.map((tag) => (
                        <View
                          key={`row-tag-${item.item_id}-${tag.tag_id}`}
                          style={{
                            backgroundColor: theme.colors.background,
                            borderRadius: theme.radius.sm,
                            paddingHorizontal: theme.spacing.xs,
                            paddingVertical: 2, // Compact chip vertical rhythm below xs (4)
                          }}
                        >
                          <ThemedText variant="caption" numberOfLines={1}>
                            {tag.name}
                          </ThemedText>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>

                {isUsable ? (
                  <RowActionPill
                    label="-1"
                    accessibilityLabel={`Use one ${item.name}`}
                    disabled={useAction.submitting}
                    hitSlop={6}
                    tabularNums
                    onPress={(event) => {
                      event.stopPropagation();
                      void useAction.run(
                        () => useOneFromItem(db, item.item_id),
                        "Failed to use item.",
                      );
                    }}
                    testID={`item-quick-use-${item.item_id}`}
                  />
                ) : null}
              </View>
            );
          }

          const cell = metricCells[column.key];
          return (
            <ThemedText
              variant="subhead"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={{
                textAlign: "right",
                color: cell.muted ? theme.colors.textMuted : theme.colors.text,
                fontVariant: ["tabular-nums"],
              }}
            >
              {cell.value}
            </ThemedText>
          );
        }}
      />
    </Pressable>
  );
};

export default ItemComponent;
