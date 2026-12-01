import RowActionPill from "@/components/Basic/RowActionPill";
import ThemedText from "@/components/Basic/ThemedText";
import { rarityColors } from "@/constants/rarity";
import { useDatabase } from "@/db/DatabaseProvider";
import { useOneFromItem } from "@/db/repositories";
import { Item, Tag } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLayout } from "@/hooks/useLayout";
import {
  InventoryDisplayPrefs,
  useInventoryDisplay,
} from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { formatWeight } from "@/utils/encumbrance";
import { InventorySortKey, InventorySortState } from "@/utils/inventorySort";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, View } from "react-native";

export const getItemColumnWidths = (
  isCompactWidth: boolean,
  fontScale: number,
) => {
  const scale = Math.max(1, Math.min(fontScale, 1.5));
  // Wide enough for the uppercase header label plus its sort arrow.
  const base = isCompactWidth
    ? { qty: 44, weight: 64, value: 62 }
    : { qty: 48, weight: 68, value: 68 };
  return {
    qty: Math.round(base.qty * scale),
    weight: Math.round(base.weight * scale),
    value: Math.round(base.value * scale),
  };
};

export interface InventoryColumn {
  key: InventorySortKey;
  label: string;
  visible: boolean;
  /** Fixed metric width; null lets the Name column take the remaining space. */
  width: number | null;
}

export const getInventoryColumns = (
  prefs: InventoryDisplayPrefs,
  columnWidths: ReturnType<typeof getItemColumnWidths>,
): InventoryColumn[] => [
  { key: "name", label: "Name", visible: true, width: null },
  {
    key: "quantity",
    label: "Qty",
    visible: prefs.showQuantity,
    width: columnWidths.qty,
  },
  {
    key: "weight",
    label: "Weight",
    visible: prefs.showWeight,
    width: columnWidths.weight,
  },
  {
    key: "value",
    label: "Value",
    visible: prefs.showValue,
    width: columnWidths.value,
  },
];

interface InventoryColumnHeaderRowProps {
  sort: InventorySortState | null;
  onToggleSort: (key: InventorySortKey) => void;
}

export const InventoryColumnHeaderRow: React.FC<
  InventoryColumnHeaderRowProps
> = ({ sort, onToggleSort }) => {
  const theme = useTheme();
  const { prefs } = useInventoryDisplay();
  const { isCompactWidth, isLargeText, fontScale } = useLayout();

  if (isLargeText) {
    return null;
  }

  const columns = getInventoryColumns(
    prefs,
    getItemColumnWidths(isCompactWidth, fontScale),
  );

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
        borderBottomWidth: theme.layout.hairline,
        borderColor: theme.colors.border,
        paddingBottom: theme.spacing.xs,
      }}
    >
      {columns.map((column) => {
        if (!column.visible) {
          return null;
        }
        const isActive = sort?.key === column.key;
        const isFlexible = column.width === null;
        const directionLabel =
          sort?.direction === "asc" ? "ascending" : "descending";

        return (
          <Pressable
            key={column.key}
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
              flex: isFlexible ? 1 : undefined,
              width: column.width ?? undefined,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: isFlexible ? "flex-start" : "flex-end",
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
      })}
    </View>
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
  const { isCompactWidth, isLargeText, fontScale } = useLayout();
  const useAction = useAsyncAction();
  const colWidths = getItemColumnWidths(isCompactWidth, fontScale);

  const hasRarityAccent = prefs.showRarity && item.rarity !== "Common";
  const isUsable = prefs.showQuickUse && tags.some((tag) => tag.is_usable);
  const visibleTags = prefs.showTags ? tags.slice(0, MAX_INLINE_TAGS) : [];
  const valueLabel =
    item.value !== null && item.value_currency !== null
      ? `${item.value} ${item.value_currency}`
      : "—";
  const totalWeight = formatWeight(item.weight * item.quantity);

  const compactMetaParts: string[] = [];
  if (isLargeText) {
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

  const metricColumns = [
    {
      key: "qty",
      visible: prefs.showQuantity,
      width: colWidths.qty,
      muted: false,
      value: item.quantity,
    },
    {
      key: "weight",
      visible: prefs.showWeight,
      width: colWidths.weight,
      muted: true,
      value: totalWeight,
    },
    {
      key: "value",
      visible: prefs.showValue,
      width: colWidths.value,
      muted: true,
      value: valueLabel,
    },
  ];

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
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.sm,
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
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <ThemedText
          variant="subhead"
          numberOfLines={isLargeText ? 3 : 2}
          style={{ color: theme.colors.text }}
        >
          {item.name}
        </ThemedText>
        {isLargeText && compactMetaParts.length > 0 ? (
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
                style={{ color: theme.colors.accent, fontWeight: "600" }}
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

      {!isLargeText &&
        metricColumns.map((column) =>
          column.visible ? (
            <ThemedText
              key={column.key}
              variant="subhead"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={{
                width: column.width,
                textAlign: "right",
                color: column.muted
                  ? theme.colors.textMuted
                  : theme.colors.text,
                fontVariant: ["tabular-nums"],
              }}
            >
              {column.value}
            </ThemedText>
          ) : null,
        )}
    </Pressable>
  );
};

export default ItemComponent;
