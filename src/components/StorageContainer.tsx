import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { Item, Storage, Tag } from "@/db/schema";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { formatCopperInDenomination } from "@/utils/currency";
import { formatWeight } from "@/utils/encumbrance";
import { InventorySortKey, InventorySortState } from "@/utils/inventorySort";
import { openAddItemFlow } from "@/utils/navigation";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import ItemComponent from "./ItemComponent";
import { InventoryColumnHeaderRow } from "./inventory/InventoryGrid";

interface EmptyContainerRowProps {
  addAccessibilityLabel: string;
  addTestID: string;
  onAddItem: () => void;
}

/** Shared "No items" plus add affordance for empty container card headers. */
const EmptyContainerRow: React.FC<EmptyContainerRowProps> = ({
  addAccessibilityLabel,
  addTestID,
  onAddItem,
}) => {
  const theme = useTheme();

  return (
    <View style={styles.emptyRow}>
      <ThemedText variant="subhead">No items</ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={addAccessibilityLabel}
        testID={addTestID}
        onPress={onAddItem}
        style={({ pressed }) => [
          styles.addItemButton,
          { opacity: pressed ? theme.opacity.pressed : 1 },
        ]}
      >
        <AntDesign name="plus" size={14} color={theme.colors.accent} />
        <ThemedText
          variant="subhead"
          style={[styles.accentLabel, { color: theme.colors.accent }]}
        >
          Add item
        </ThemedText>
      </Pressable>
    </View>
  );
};

export interface StorageContainerHeaderProps {
  storage: Storage;
  itemCount: number;
  effectiveWeight: number;
  valueCopper: number;
  isCollapsed: boolean;
  sort: InventorySortState | null;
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
  onToggleSort,
  onToggleCollapse,
}) => {
  const theme = useTheme();
  const db = useDatabase();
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
        <EmptyContainerRow
          addAccessibilityLabel={`Add item to ${storage.name}`}
          addTestID={`container-add-item-${storage.storage_location_id}`}
          onAddItem={() => {
            openAddItemFlow(db, storage.storage_location_id);
          }}
        />
      );
    }
    return <InventoryColumnHeaderRow sort={sort} onToggleSort={onToggleSort} />;
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface },
        isStandaloneCard && [
          styles.cardStandalone,
          { boxShadow: theme.shadows.card },
        ],
        isStandaloneCard ? null : styles.cardJoined,
      ]}
      testID={`container-card-${storage.storage_location_id}`}
    >
      <View
        style={[
          styles.headerRow,
          { marginBottom: isCollapsed ? 0 : spacing.sm },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: !isCollapsed }}
          accessibilityLabel={`${storage.name}, ${metaParts.join(", ")}`}
          onPress={onToggleCollapse}
          style={({ pressed }) => [
            styles.collapseButton,
            { opacity: pressed ? theme.opacity.pressed : 1 },
          ]}
          testID={`container-collapse-${storage.storage_location_id}`}
        >
          <AntDesign
            name={isCollapsed ? "right" : "down"}
            size={12}
            color={theme.colors.textMuted}
          />
          <View style={styles.headerText}>
            <ThemedText variant="headline" numberOfLines={2}>
              {storage.name}
            </ThemedText>
            <ThemedText variant="caption" tabularNums>
              {metaParts.join(" · ")}
            </ThemedText>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${storage.name} options`}
          onPress={() => {
            router.push({
              pathname: "/ContainerMenuSheet",
              params: {
                storageId: storage.storage_location_id,
              },
            });
          }}
          style={({ pressed }) => [
            styles.optionsButton,
            { opacity: pressed ? theme.opacity.pressed : 1 },
          ]}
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
  onToggleSort: (key: InventorySortKey) => void;
}

/** Flat-view card header: one "All items" card spanning every container. */
export const StorageAllItemsHeader: React.FC<StorageAllItemsHeaderProps> = ({
  itemCount,
  valueCopper,
  sort,
  onToggleSort,
}) => {
  const theme = useTheme();
  const db = useDatabase();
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
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface },
        isStandaloneCard && [
          styles.cardStandalone,
          { boxShadow: theme.shadows.card },
        ],
        isStandaloneCard ? null : styles.cardJoined,
      ]}
      testID="all-items-card"
    >
      <View style={styles.allItemsHeaderText}>
        <ThemedText variant="headline" numberOfLines={1}>
          All items
        </ThemedText>
        <ThemedText variant="caption" tabularNums>
          {metaParts.join(" · ")}
        </ThemedText>
      </View>
      {isStandaloneCard ? (
        <EmptyContainerRow
          addAccessibilityLabel="Add item"
          addTestID="all-items-add-item"
          onAddItem={() => {
            openAddItemFlow(db);
          }}
        />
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
      style={[
        styles.itemRowShell,
        { backgroundColor: theme.colors.surface },
        isCardEnd ? styles.itemRowCardEnd : styles.itemRowCardJoined,
      ]}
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
      style={[styles.footerShell, { backgroundColor: theme.colors.surface }]}
    >
      <View style={styles.footerActions}>
        {nextPageCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              nextPageCount === 1
                ? "Show 1 more item"
                : `Show ${nextPageCount} more items`
            }
            onPress={onShowMore}
            style={({ pressed }) => [
              styles.footerButton,
              { opacity: pressed ? theme.opacity.pressed : 1 },
            ]}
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
            onPress={onShowFewer}
            style={({ pressed }) => [
              styles.footerButton,
              { opacity: pressed ? theme.opacity.pressed : 1 },
            ]}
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

const styles = StyleSheet.create({
  card: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderCurve: "continuous",
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  cardStandalone: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    paddingBottom: spacing.md,
    marginBottom: spacing.sm,
  },
  cardJoined: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingBottom: 0,
    marginBottom: 0,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  collapseButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  optionsButton: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  addItemButton: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: layout.touchMin,
    gap: spacing.xs,
  },
  accentLabel: {
    fontWeight: "600",
  },
  allItemsHeaderText: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  itemRowShell: {
    paddingHorizontal: spacing.md,
    borderCurve: "continuous",
  },
  itemRowCardJoined: {
    paddingBottom: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    marginBottom: 0,
  },
  itemRowCardEnd: {
    paddingBottom: spacing.md,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    marginBottom: spacing.sm,
  },
  footerShell: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    borderCurve: "continuous",
    marginBottom: spacing.sm,
  },
  footerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  footerButton: {
    minHeight: layout.touchMin,
    justifyContent: "center",
  },
});
