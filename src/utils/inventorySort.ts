import type { InventoryColumnKey } from "@/constants/inventoryColumns";
import type { Item } from "@/db/schema";
import {
  amountToBase,
  type CurrencySystem,
  itemStackBase,
} from "@/utils/currency";
import { toNonNegative } from "@/utils/numbers";

export type InventorySortKey = InventoryColumnKey;
type SortDirection = "asc" | "desc";

export interface InventorySortState {
  key: InventorySortKey;
  direction: SortDirection;
}

type SortableItem = Pick<
  Item,
  "name" | "quantity" | "weight" | "value" | "value_currency"
>;

const NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: "base" });

// First tap on a column sorts by its natural direction: names read A→Z while
// numeric columns are most useful high→low.
const DEFAULT_DIRECTION: Record<InventorySortKey, SortDirection> = {
  name: "asc",
  quantity: "desc",
  weight: "desc",
  value: "desc",
};

export const cycleInventorySort = (
  current: InventorySortState | null,
  key: InventorySortKey,
): InventorySortState | null => {
  if (current === null || current.key !== key) {
    return { key, direction: DEFAULT_DIRECTION[key] };
  }
  if (current.direction === DEFAULT_DIRECTION[key]) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }
  return null;
};

const compareNames = (a: SortableItem, b: SortableItem): number =>
  NAME_COLLATOR.compare(a.name, b.name);

const hasValue = (
  item: SortableItem,
): item is SortableItem & {
  value: number;
  value_currency: NonNullable<Item["value_currency"]>;
} =>
  item.value !== null &&
  Number.isFinite(item.value) &&
  item.value_currency !== null;

const unitBase = (system: CurrencySystem, item: SortableItem): number =>
  hasValue(item)
    ? amountToBase(system, toNonNegative(item.value), item.value_currency)
    : 0;

// Sorting stays in memory: measured faster than a SQLite re-query, keeps the
// single live subscription, and preserves Phase 6 data-driven currency rules.
export const sortInventoryItems = <T extends SortableItem>(
  items: readonly T[],
  sort: InventorySortState | null,
  system: CurrencySystem,
): readonly T[] => {
  if (sort === null) {
    return items;
  }

  const direction = sort.direction === "asc" ? 1 : -1;

  if (sort.key === "name") {
    return [...items].sort((a, b) => direction * compareNames(a, b));
  }

  if (sort.key === "quantity") {
    return [...items].sort((a, b) => {
      const diff = a.quantity - b.quantity;
      return diff !== 0 ? direction * diff : compareNames(a, b);
    });
  }

  if (sort.key === "weight") {
    // Decorate once so total weight is O(N), not recomputed inside every
    // comparator call (O(N log N)).
    const decorated = items.map((item) => ({
      item,
      totalWeight: item.weight * item.quantity,
    }));
    decorated.sort((a, b) => {
      const diff = a.totalWeight - b.totalWeight;
      return diff !== 0 ? direction * diff : compareNames(a.item, b.item);
    });
    return decorated.map((entry) => entry.item);
  }

  // Value: items without a price always sit at the bottom, independent of
  // direction, so the unpriced tail never floats to the top on a flip.
  const decorated = items.map((item) => ({
    item,
    priced: hasValue(item),
    unit: unitBase(system, item),
    stack: itemStackBase(system, item),
  }));
  decorated.sort((a, b) => {
    if (!a.priced && !b.priced) {
      return compareNames(a.item, b.item);
    }
    if (!a.priced) {
      return 1;
    }
    if (!b.priced) {
      return -1;
    }
    const unitDiff = a.unit - b.unit;
    if (unitDiff !== 0) {
      return direction * unitDiff;
    }
    const stackDiff = a.stack - b.stack;
    if (stackDiff !== 0) {
      return direction * stackDiff;
    }
    return compareNames(a.item, b.item);
  });
  return decorated.map((entry) => entry.item);
};
