import { spacing } from "@/constants/theme";
import type { InventoryDisplayPrefs } from "@/stores/InventoryDisplayContext";

export type InventoryColumnKey = "name" | "quantity" | "weight" | "value";
export type InventoryMetricColumnKey = Exclude<InventoryColumnKey, "name">;
type InventoryColumnPrefKey = "showQuantity" | "showWeight" | "showValue";

/** Off-grid 11pt sort glyph; `layout.icon.xs` (12) would widen every metric header. */
export const INVENTORY_SORT_ARROW_SIZE = 11;

/** Glyph plus the spacing.xs gap every metric header always reserves. */
export const INVENTORY_SORT_ARROW_SLOT = INVENTORY_SORT_ARROW_SIZE + spacing.xs;

// Off-grid cap: outlier values shrink inside the cell (adjustsFontSizeToFit)
// instead of widening the metric column until the name column has no room.
export const INVENTORY_METRIC_MAX_WIDTH = 96;

export interface InventoryColumnDef {
  key: InventoryColumnKey;
  label: string;
  settingsLabel: string;
  prefKey: InventoryColumnPrefKey | null;
  align: "start" | "end";
  /** Metric only: width before the measuring layer reports, and outside the inventory screen. */
  fallbackWidth: number;
}

const NAME_COLUMN: InventoryColumnDef = {
  key: "name",
  label: "Name",
  settingsLabel: "Name",
  prefKey: null,
  align: "start",
  fallbackWidth: 0,
};

const QUANTITY_COLUMN: InventoryColumnDef = {
  key: "quantity",
  label: "Qty",
  settingsLabel: "Quantity",
  prefKey: "showQuantity",
  align: "end",
  fallbackWidth: 44,
};

const WEIGHT_COLUMN: InventoryColumnDef = {
  key: "weight",
  label: "Wt",
  settingsLabel: "Weight",
  prefKey: "showWeight",
  align: "end",
  fallbackWidth: 64,
};

const VALUE_COLUMN: InventoryColumnDef = {
  key: "value",
  label: "Value",
  settingsLabel: "Value",
  prefKey: "showValue",
  align: "end",
  fallbackWidth: 68,
};

export const INVENTORY_COLUMNS_BY_KEY: Record<
  InventoryColumnKey,
  InventoryColumnDef
> = {
  name: NAME_COLUMN,
  quantity: QUANTITY_COLUMN,
  weight: WEIGHT_COLUMN,
  value: VALUE_COLUMN,
};

export const INVENTORY_COLUMNS: readonly InventoryColumnDef[] = [
  INVENTORY_COLUMNS_BY_KEY.name,
  INVENTORY_COLUMNS_BY_KEY.quantity,
  INVENTORY_COLUMNS_BY_KEY.weight,
  INVENTORY_COLUMNS_BY_KEY.value,
];

export const isColumnVisible = (
  def: InventoryColumnDef,
  prefs: InventoryDisplayPrefs,
): boolean => (def.prefKey === null ? true : prefs[def.prefKey]);
