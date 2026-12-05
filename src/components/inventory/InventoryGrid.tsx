import OverlineLabel from "@/components/Basic/OverlineLabel";
import { useInventoryColumnWidths } from "@/components/inventory/InventoryColumnWidths";
import {
  INVENTORY_COLUMNS,
  INVENTORY_SORT_ARROW_SIZE,
  InventoryColumnDef,
  isColumnVisible,
} from "@/constants/inventoryColumns";
import { layout, spacing } from "@/constants/theme";
import { useLayout } from "@/hooks/useLayout";
import { useInventoryDisplay } from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import { InventorySortKey, InventorySortState } from "@/utils/inventorySort";
import { Ionicons } from "@expo/vector-icons";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

interface InventoryGridRowProps {
  columns: readonly InventoryColumnDef[];
  style?: StyleProp<ViewStyle>;
  renderColumn: (column: InventoryColumnDef) => React.ReactNode;
}

/**
 * Shared column geometry: headers and item rows pass the same descriptors here
 * so every metric cell aligns pixel-for-pixel, whether or not a row shows the
 * quick-use pill. Metric widths come from the measuring layer; without it each
 * column keeps its fallback width.
 */
export const InventoryGridRow: React.FC<InventoryGridRowProps> = ({
  columns,
  style,
  renderColumn,
}) => {
  const columnWidths = useInventoryColumnWidths();

  return (
    <View style={[styles.gridRow, style]}>
      {columns.map((column) => {
        const key = column.key;
        const width =
          key === "name"
            ? undefined
            : (columnWidths[key] ?? column.fallbackWidth);

        return (
          <View
            key={key}
            style={
              key === "name"
                ? styles.nameColumn
                : [styles.metricColumn, { width }]
            }
          >
            {renderColumn(column)}
          </View>
        );
      })}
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
  const { shouldStack } = useLayout();

  if (shouldStack) {
    return null;
  }

  const visibleColumns = INVENTORY_COLUMNS.filter((column) =>
    isColumnVisible(column, prefs),
  );

  return (
    <InventoryGridRow
      columns={visibleColumns}
      style={[styles.headerRow, { borderColor: theme.colors.border }]}
      renderColumn={(column) => {
        const key = column.key;
        const isMetric = key !== "name";
        const isActive = sort?.key === key;
        const directionLabel =
          sort?.direction === "asc" ? "ascending" : "descending";
        const sortIcon = isActive ? (
          <Ionicons
            name={sort?.direction === "asc" ? "arrow-up" : "arrow-down"}
            size={INVENTORY_SORT_ARROW_SIZE}
            color={theme.colors.accent}
          />
        ) : null;
        // Metric headers always reserve the slot so widths never move with
        // sort. End-aligned columns put it before the label: the label's right
        // edge then lands on the column edge the values right-align to.
        const arrow = isMetric ? (
          <View style={styles.sortArrowSlot}>{sortIcon}</View>
        ) : (
          sortIcon
        );
        const arrowBeforeLabel = column.align === "end";

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isActive
                ? `Sort by ${column.settingsLabel}, currently ${directionLabel}`
                : `Sort by ${column.settingsLabel}`
            }
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            onPress={() => onToggleSort(key)}
            testID={`sort-col-${key}`}
            style={({ pressed }) => [
              styles.sortHeader,
              {
                justifyContent:
                  column.align === "end" ? "flex-end" : "flex-start",
                opacity: pressed ? theme.opacity.pressed : 1,
              },
            ]}
          >
            {arrowBeforeLabel ? arrow : null}
            <OverlineLabel
              bold={isActive}
              numberOfLines={1}
              style={[
                isActive && { color: theme.colors.accent },
                styles.headerLabel,
              ]}
            >
              {column.label}
            </OverlineLabel>
            {arrowBeforeLabel ? null : arrow}
          </Pressable>
        );
      }}
    />
  );
};

const styles = StyleSheet.create({
  gridRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  nameColumn: {
    flex: 1,
    minWidth: 0,
  },
  metricColumn: {
    flexShrink: 0,
  },
  headerRow: {
    borderBottomWidth: layout.hairline,
    paddingBottom: spacing.xs,
  },
  sortHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    minHeight: layout.controlSm,
  },
  sortArrowSlot: {
    width: INVENTORY_SORT_ARROW_SIZE,
    alignItems: "center",
  },
  headerLabel: {
    flexShrink: 1,
  },
});
