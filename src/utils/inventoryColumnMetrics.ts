import type { InventoryMetricColumnKey } from "@/constants/inventoryColumns";
import type { Item } from "@/db/schema";
import { formatWeight } from "@/utils/encumbrance";

const MIN_CANDIDATES = 3;
const MAX_CANDIDATES = 6;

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

// Rough relative glyph widths so "1000 gp" outranks "10.5 gp" despite equal
// length; the measuring layer still decides the real width.
const NARROW_GLYPHS = new Set([".", ",", " "]);
const estimateWidth = (text: string): number => {
  let width = 0;
  for (const char of text) {
    width += NARROW_GLYPHS.has(char) ? 0.5 : 1;
  }
  return width;
};

const widestCandidates = (values: Set<string>): string[] => {
  const ranked = [...values]
    .map((text) => ({ text, estimate: estimateWidth(text) }))
    .sort((a, b) => b.estimate - a.estimate);
  const cutoff = ranked[MIN_CANDIDATES - 1]?.estimate ?? 0;
  return ranked
    .filter(
      (entry, index) => index < MIN_CANDIDATES || entry.estimate >= cutoff,
    )
    .slice(0, MAX_CANDIDATES)
    .map((entry) => entry.text);
};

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
    quantity: widestCandidates(quantity),
    weight: widestCandidates(weight),
    value: widestCandidates(value),
  };
};
