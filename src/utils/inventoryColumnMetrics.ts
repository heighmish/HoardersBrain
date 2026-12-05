import type { InventoryMetricColumnKey } from "@/constants/inventoryColumns";
import type { Item } from "@/db/schema";
import { formatWeight } from "@/utils/encumbrance";

const MAX_CANDIDATES = 3;

type MetricItem = Pick<
  Item,
  "quantity" | "weight" | "value" | "value_currency"
>;

/** Value cell copy shared by item rows and the column-width measuring layer. */
const formatItemValue = (item: MetricItem): string =>
  item.value !== null && item.value_currency !== null
    ? `${item.value} ${item.value_currency}`
    : "—";

/** Exact strings ItemComponent renders into each metric cell. */
export const formatInventoryMetricValue = (
  key: InventoryMetricColumnKey,
  item: MetricItem,
): string => {
  if (key === "quantity") {
    return String(item.quantity);
  }
  if (key === "weight") {
    return formatWeight(item.weight * item.quantity);
  }
  return formatItemValue(item);
};

const topLongest = (values: Set<string>): string[] =>
  [...values].sort((a, b) => b.length - a.length).slice(0, MAX_CANDIDATES);

/**
 * Widest-plausible cell strings for the current character's whole inventory.
 * The measuring layer renders these once; feeding it every item would pay a
 * layout cost proportional to the inventory on each change.
 */
export const getInventoryMetricCandidates = (
  items: readonly MetricItem[],
): Record<InventoryMetricColumnKey, string[]> => {
  const quantity = new Set<string>();
  const weight = new Set<string>();
  const value = new Set<string>();

  for (const item of items) {
    quantity.add(formatInventoryMetricValue("quantity", item));
    weight.add(formatInventoryMetricValue("weight", item));
    value.add(formatInventoryMetricValue("value", item));
  }

  return {
    quantity: topLongest(quantity),
    weight: topLongest(weight),
    value: topLongest(value),
  };
};
