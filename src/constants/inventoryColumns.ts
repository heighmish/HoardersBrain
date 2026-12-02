import type { InventoryDisplayPrefs } from "@/stores/InventoryDisplayContext";

export type InventoryColumnKey = "name" | "quantity" | "weight" | "value";
export type InventoryMetricColumnKey = Exclude<InventoryColumnKey, "name">;
export type InventoryColumnPrefKey =
  "showQuantity" | "showWeight" | "showValue";

export interface InventoryColumnDef {
  key: InventoryColumnKey;
  label: string;
  settingsLabel: string;
  prefKey: InventoryColumnPrefKey | null;
  align: "start" | "end";
  flex: number;
  minWidth: number;
}

const NAME_COLUMN: InventoryColumnDef = {
  key: "name",
  label: "Name",
  settingsLabel: "Name",
  prefKey: null,
  align: "start",
  flex: 2.4,
  minWidth: 0,
};

const QUANTITY_COLUMN: InventoryColumnDef = {
  key: "quantity",
  label: "Qty",
  settingsLabel: "Quantity",
  prefKey: "showQuantity",
  align: "end",
  flex: 0.35,
  minWidth: 44,
};

const WEIGHT_COLUMN: InventoryColumnDef = {
  key: "weight",
  label: "Weight",
  settingsLabel: "Weight",
  prefKey: "showWeight",
  align: "end",
  flex: 0.55,
  minWidth: 64,
};

const VALUE_COLUMN: InventoryColumnDef = {
  key: "value",
  label: "Value",
  settingsLabel: "Value",
  prefKey: "showValue",
  align: "end",
  flex: 0.55,
  minWidth: 68,
};

// Metric flex weights stay small against Name (flex: 2.4) so titles stay
// single-line on 390pt phones while metric columns still scale on wider
// screens via minWidth + flex. Phase 8 custom attributes belong in the
// secondary metadata line rather than a 5th/6th numeric column.
export const INVENTORY_COLUMNS: readonly InventoryColumnDef[] = [
  NAME_COLUMN,
  QUANTITY_COLUMN,
  WEIGHT_COLUMN,
  VALUE_COLUMN,
];

export const INVENTORY_COLUMN_BY_KEY: Record<
  InventoryColumnKey,
  InventoryColumnDef
> = {
  name: NAME_COLUMN,
  quantity: QUANTITY_COLUMN,
  weight: WEIGHT_COLUMN,
  value: VALUE_COLUMN,
};

export const isColumnVisible = (
  def: InventoryColumnDef,
  prefs: InventoryDisplayPrefs,
): boolean => (def.prefKey === null ? true : prefs[def.prefKey]);
