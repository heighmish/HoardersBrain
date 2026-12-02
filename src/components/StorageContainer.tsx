import ThemedText from "@/components/Basic/ThemedText";
import { Item, Storage, Tag } from "@/db/schema";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { formatCopperInDenomination } from "@/utils/currency";
import { formatWeight } from "@/utils/encumbrance";
import { InventorySortKey, InventorySortState } from "@/utils/inventorySort";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, View } from "react-native";
import ItemComponent, { InventoryColumnHeaderRow } from "./ItemComponent";

export interface StorageContainerHeaderProps {
  storage: Storage;
  itemCount: number;
  effectiveWeight: number;
  valueCopper: number;
  isCollapsed: boolean;
  sort: InventorySortState | null;
  hasTemplates?: boolean;
  onToggleSort: (key: InventorySortKey) => void;
  onToggleCollapse: () => void;
}

export const StorageContainerHeader: React.FC<StorageContainerHeaderProps> = ({
  storage,
  itemCount,
  effectiveWeight,
  valueCopper,
  isCollapsed,
  sort,
  hasTemplates = false,
  onToggleSort,
  onToggleCollapse,
}) => {
  const theme = useTheme();
  const { prefs } = useInventoryDisplay();

  const metaParts: string[] = [];
  if (prefs.showWeight) {
    metaParts.push(`Weight ${formatWeight(effectiveWeight)}`);
  }
  if (storage.is_fixed_weight) {
    metaParts.push("Fixed");
  }
  if (!storage.carrying) {
    metaParts.push("Stowed");
  }
  if (prefs.showValue && valueCopper > 0) {
    metaParts.push(formatCopperInDenomination(valueCopper, "gp"));
  }
  metaParts.push(itemCount === 1 ? "1 item" : `${itemCount} items`);

  const isStandaloneCard = isCollapsed || itemCount === 0;

  const renderHeaderBody = () => {
    if (isCollapsed) {
      return null;
    }
    if (itemCount === 0) {
      return (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: theme.spacing.sm,
          }}
        >
          <ThemedText variant="subhead">No items</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add item to ${storage.name}`}
            testID={`container-add-item-${storage.storage_location_id}`}
            hitSlop={8}
            onPress={() => {
              router.push({
                pathname: hasTemplates ? "/AddFromLibrary" : "/CreateItemForm",
                params: { storageId: storage.storage_location_id },
              });
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xs,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
          >
            <AntDesign name="plus" size={14} color={theme.colors.accent} />
            <ThemedText
              variant="subhead"
              style={{ color: theme.colors.accent, fontWeight: "600" }}
            >
              Add item
            </ThemedText>
          </Pressable>
        </View>
      );
    }
    return <InventoryColumnHeaderRow sort={sort} onToggleSort={onToggleSort} />;
  };

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        boxShadow: isStandaloneCard ? theme.shadows.card : undefined,
        borderTopLeftRadius: theme.radius.lg,
        borderTopRightRadius: theme.radius.lg,
        borderBottomLeftRadius: isStandaloneCard ? theme.radius.lg : 0,
        borderBottomRightRadius: isStandaloneCard ? theme.radius.lg : 0,
        borderCurve: "continuous",
        paddingTop: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        paddingBottom: isStandaloneCard ? theme.spacing.md : 0,
        marginBottom: isStandaloneCard ? theme.spacing.sm : 0,
      }}
      testID={`container-card-${storage.storage_location_id}`}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: theme.spacing.sm,
          marginBottom: isCollapsed ? 0 : theme.spacing.sm,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: !isCollapsed }}
          accessibilityLabel={
            isCollapsed ? `Expand ${storage.name}` : `Collapse ${storage.name}`
          }
          onPress={onToggleCollapse}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing.sm,
            opacity: pressed ? theme.opacity.pressed : 1,
          })}
          testID={`container-collapse-${storage.storage_location_id}`}
        >
          <AntDesign
            name={isCollapsed ? "right" : "down"}
            size={12}
            color={theme.colors.textMuted}
          />
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            <ThemedText variant="headline" numberOfLines={1}>
              {storage.name}
            </ThemedText>
            <ThemedText
              variant="caption"
              numberOfLines={1}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {metaParts.join(" · ")}
            </ThemedText>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Container options"
          onPress={() => {
            router.push({
              pathname: "/ContainerMenuSheet",
              params: {
                storageId: storage.storage_location_id,
              },
            });
          }}
          style={({ pressed }) => ({
            padding: theme.spacing.sm,
            margin: -theme.spacing.sm,
            opacity: pressed ? 0.6 : 1,
          })}
          testID={`container-menu-${storage.storage_location_id}`}
        >
          <AntDesign name="ellipsis" size={20} color={theme.colors.textMuted} />
        </Pressable>
      </View>

      {renderHeaderBody()}
    </View>
  );
};

export interface StorageAllItemsHeaderProps {
  itemCount: number;
  valueCopper: number;
  sort: InventorySortState | null;
  hasTemplates?: boolean;
  onToggleSort: (key: InventorySortKey) => void;
}

/** Flat-view card header: one "All items" card spanning every container. */
export const StorageAllItemsHeader: React.FC<StorageAllItemsHeaderProps> = ({
  itemCount,
  valueCopper,
  sort,
  hasTemplates = false,
  onToggleSort,
}) => {
  const theme = useTheme();
  const { prefs } = useInventoryDisplay();
  const isStandaloneCard = itemCount === 0;

  const countLabel = itemCount === 1 ? "1 item" : `${itemCount} items`;
  const metaParts: string[] = [];
  if (prefs.showValue && valueCopper > 0) {
    metaParts.push(formatCopperInDenomination(valueCopper, "gp"));
  }
  metaParts.push(countLabel);

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        boxShadow: isStandaloneCard ? theme.shadows.card : undefined,
        borderTopLeftRadius: theme.radius.lg,
        borderTopRightRadius: theme.radius.lg,
        borderBottomLeftRadius: isStandaloneCard ? theme.radius.lg : 0,
        borderBottomRightRadius: isStandaloneCard ? theme.radius.lg : 0,
        borderCurve: "continuous",
        paddingTop: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        paddingBottom: isStandaloneCard ? theme.spacing.md : 0,
        marginBottom: isStandaloneCard ? theme.spacing.sm : 0,
      }}
      testID="all-items-card"
    >
      <View
        style={{
          gap: theme.spacing.xs,
          marginBottom: theme.spacing.sm,
        }}
      >
        <ThemedText variant="headline" numberOfLines={1}>
          All items
        </ThemedText>
        <ThemedText
          variant="caption"
          numberOfLines={1}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {metaParts.join(" · ")}
        </ThemedText>
      </View>
      {isStandaloneCard ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: theme.spacing.sm,
          }}
        >
          <ThemedText variant="subhead">No items</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add item"
            testID="all-items-add-item"
            hitSlop={8}
            onPress={() => {
              router.push(hasTemplates ? "/AddFromLibrary" : "/CreateItemForm");
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.xs,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
          >
            <AntDesign name="plus" size={14} color={theme.colors.accent} />
            <ThemedText
              variant="subhead"
              style={{ color: theme.colors.accent, fontWeight: "600" }}
            >
              Add item
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        <InventoryColumnHeaderRow sort={sort} onToggleSort={onToggleSort} />
      )}
    </View>
  );
};

export interface StorageContainerItemRowProps {
  item: Item;
  tags?: readonly Tag[];
  isLastItem: boolean;
  isCardEnd: boolean;
  containerName?: string;
}

export const StorageContainerItemRow: React.FC<
  StorageContainerItemRowProps
> = ({ item, tags, isLastItem, isCardEnd, containerName }) => {
  const theme = useTheme();

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        paddingHorizontal: theme.spacing.md,
        paddingBottom: isCardEnd ? theme.spacing.md : 0,
        borderBottomLeftRadius: isCardEnd ? theme.radius.lg : 0,
        borderBottomRightRadius: isCardEnd ? theme.radius.lg : 0,
        borderCurve: "continuous",
        marginBottom: isCardEnd ? theme.spacing.sm : 0,
      }}
    >
      <ItemComponent
        item={item}
        tags={tags}
        isLast={isLastItem}
        containerName={containerName}
      />
    </View>
  );
};

export interface StorageContainerFooterProps {
  storageId: number;
  nextPageCount: number;
  canCollapse: boolean;
  onShowMore: () => void;
  onShowFewer: () => void;
}

export const StorageContainerFooter: React.FC<StorageContainerFooterProps> = ({
  storageId,
  nextPageCount,
  canCollapse,
  onShowMore,
  onShowFewer,
}) => {
  const theme = useTheme();

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.md,
        borderBottomLeftRadius: theme.radius.lg,
        borderBottomRightRadius: theme.radius.lg,
        borderCurve: "continuous",
        marginBottom: theme.spacing.sm,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: theme.spacing.md,
          paddingTop: theme.spacing.xs,
        }}
      >
        {nextPageCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              nextPageCount === 1
                ? "Show 1 more item"
                : `Show ${nextPageCount} more items`
            }
            hitSlop={8}
            onPress={onShowMore}
            style={({ pressed }) => ({
              paddingVertical: theme.spacing.xs,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
            testID={`container-expand-${storageId}`}
          >
            <ThemedText
              variant="subhead"
              style={{ color: theme.colors.accent }}
            >
              {`Show ${nextPageCount} more`}
            </ThemedText>
          </Pressable>
        ) : null}
        {canCollapse ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show fewer items"
            hitSlop={8}
            onPress={onShowFewer}
            style={({ pressed }) => ({
              paddingVertical: theme.spacing.xs,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
            testID={`container-show-fewer-${storageId}`}
          >
            <ThemedText
              variant="subhead"
              style={{ color: theme.colors.accent }}
            >
              Show fewer
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};
