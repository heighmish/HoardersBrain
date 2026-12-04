import OverlineLabel from "@/components/Basic/OverlineLabel";
import {
  INVENTORY_COLUMNS,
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
 * quick-use pill.
 */
export const InventoryGridRow: React.FC<InventoryGridRowProps> = ({
  columns,
  style,
  renderColumn,
}) => (
  <View style={[styles.gridRow, style]}>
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
  const inlineMetrics = !isLargeText && !(isCompactWidth && fontScale > 1.15);

  if (!inlineMetrics) {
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
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            onPress={() => onToggleSort(column.key)}
            testID={`sort-col-${column.key}`}
            style={({ pressed }) => [
              styles.sortHeader,
              {
                justifyContent:
                  column.align === "end" ? "flex-end" : "flex-start",
                opacity: pressed ? theme.opacity.pressed : 1,
              },
            ]}
          >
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

const styles = StyleSheet.create({
  gridRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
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
  headerLabel: {
    flexShrink: 1,
  },
});
