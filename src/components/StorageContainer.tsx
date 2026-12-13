import IconButton from "@/components/Basic/IconButton";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { Item, Storage, Tag } from "@/db/schema";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  formatWeight,
  summarizeContainerCapacity,
} from "@/utils/encumbrance";
import { InventorySortKey, InventorySortState } from "@/utils/inventorySort";
import { openAddItemFlow } from "@/utils/navigation";
import { formatCount } from "@/utils/text";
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

/** Surface card shell shared by the container header and the flat "All items" header. */
const HeaderCard: React.FC<{
  standalone: boolean;
  testID: string;
  children: React.ReactNode;
}> = ({ standalone, testID, children }) => {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.colors.surface },
        standalone && [
          styles.cardStandalone,
          { boxShadow: theme.shadows.card },
        ],
      ]}
      testID={testID}
    >
      {children}
    </View>
  );
};

export interface StorageContainerHeaderProps {
  storage: Storage;
  itemCount: number;
  contentsWeight: number;
  effectiveWeight: number;
  valueLabel: string | null;
  isCollapsed: boolean;
  sort: InventorySortState | null;
  onToggleSort: (key: InventorySortKey) => void;
  onToggleCollapse: () => void;
}

export const StorageContainerHeader: React.FC<StorageContainerHeaderProps> = ({
  storage,
  itemCount,
  contentsWeight,
  effectiveWeight,
  valueLabel,
  isCollapsed,
  sort,
  onToggleSort,
  onToggleCollapse,
}) => {
  const theme = useTheme();
  const db = useDatabase();
  const { prefs } = useInventoryDisplay();

  const capacity = summarizeContainerCapacity(
    contentsWeight,
    storage.max_capacity,
  );
  const isOverCapacity = prefs.showWeight && capacity?.isOverLimit === true;

  const metaParts: string[] = [];
  if (prefs.showWeight) {
    metaParts.push(`Weight ${formatWeight(effectiveWeight)}`);
    if (capacity !== null) {
      metaParts.push(
        `Capacity ${capacity.usedFormatted}/${capacity.limitFormatted}`,
      );
    }
  }
  if (storage.is_fixed_weight) {
    metaParts.push("Fixed");
  }
  if (!storage.carrying) {
    metaParts.push("Stowed");
  }
  if (prefs.showValue && valueLabel !== null) {
    metaParts.push(valueLabel);
  }
  metaParts.push(formatCount(itemCount, "item"));

  const accessibilityParts = isOverCapacity
    ? [...metaParts, "Over capacity"]
    : metaParts;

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
    <HeaderCard
      standalone={isStandaloneCard}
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
          accessibilityLabel={`${storage.name}, ${accessibilityParts.join(", ")}`}
          onPress={onToggleCollapse}
          style={({ pressed }) => [
            styles.collapseButton,
            { opacity: pressed ? theme.opacity.pressed : 1 },
          ]}
          testID={`container-collapse-${storage.storage_location_id}`}
        >
          <AntDesign
            name={isCollapsed ? "right" : "down"}
            size={layout.icon.xs}
            color={theme.colors.textMuted}
          />
          <View style={styles.headerText}>
            <ThemedText variant="headline" numberOfLines={2}>
              {storage.name}
            </ThemedText>
            <ThemedText variant="caption" tabularNums>
              {metaParts.join(" · ")}
            </ThemedText>
            {isOverCapacity ? (
              <ThemedText
                variant="caption"
                style={[styles.overLimitLabel, { color: theme.colors.error }]}
                testID={`container-over-capacity-${storage.storage_location_id}`}
              >
                Over limit
              </ThemedText>
            ) : null}
          </View>
        </Pressable>
        <IconButton
          accessibilityLabel={`${storage.name} options`}
          onPress={() => {
            router.push({
              pathname: "/ContainerMenuSheet",
              params: {
                storageId: storage.storage_location_id,
              },
            });
          }}
          testID={`container-menu-${storage.storage_location_id}`}
        >
          <AntDesign
            name="ellipsis"
            size={layout.icon.md}
            color={theme.colors.textMuted}
          />
        </IconButton>
      </View>

      {renderHeaderBody()}
    </HeaderCard>
  );
};

export interface StorageAllItemsHeaderProps {
  itemCount: number;
  valueLabel: string | null;
  sort: InventorySortState | null;
  onToggleSort: (key: InventorySortKey) => void;
}

/** Flat-view card header: one "All items" card spanning every container. */
export const StorageAllItemsHeader: React.FC<StorageAllItemsHeaderProps> = ({
  itemCount,
  valueLabel,
  sort,
  onToggleSort,
}) => {
  const db = useDatabase();
  const { prefs } = useInventoryDisplay();
  const isStandaloneCard = itemCount === 0;

  const countLabel = formatCount(itemCount, "item");
  const metaParts: string[] = [];
  if (prefs.showValue && valueLabel !== null) {
    metaParts.push(valueLabel);
  }
  metaParts.push(countLabel);

  return (
    <HeaderCard standalone={isStandaloneCard} testID="all-items-card">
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
    </HeaderCard>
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
        isCardEnd && styles.itemRowCardEnd,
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

/** Accent footer action shared by the show-more and show-fewer links. */
const FooterLink: React.FC<{
  label: string;
  accessibilityLabel: string;
  testID: string;
  onPress: () => void;
}> = ({ label, accessibilityLabel, testID, onPress }) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.footerButton,
        { opacity: pressed ? theme.opacity.pressed : 1 },
      ]}
      testID={testID}
    >
      <ThemedText variant="subhead" style={{ color: theme.colors.accent }}>
        {label}
      </ThemedText>
    </Pressable>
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
          <FooterLink
            label={`Show ${nextPageCount} more`}
            accessibilityLabel={`Show ${formatCount(nextPageCount, "more item", "more items")}`}
            testID={`container-expand-${storageId}`}
            onPress={onShowMore}
          />
        ) : null}
        {canCollapse ? (
          <FooterLink
            label="Show fewer"
            accessibilityLabel="Show fewer items"
            testID={`container-show-fewer-${storageId}`}
            onPress={onShowFewer}
          />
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
  overLimitLabel: {
    fontWeight: "600",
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
