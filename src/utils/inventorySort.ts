import type { Item } from "@/db/schema";
import { amountToCopper } from "@/utils/currency";
import { toNonNegative } from "@/utils/numbers";

export type InventorySortKey = "name" | "quantity" | "weight" | "value";
export type SortDirection = "asc" | "desc";

export interface InventorySortState {
  key: InventorySortKey;
  direction: SortDirection;
}

type SortableItem = Pick<
  Item,
  "name" | "quantity" | "weight" | "value" | "value_currency"
>;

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
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

const hasValue = (
  item: SortableItem,
): item is SortableItem & {
  value: number;
  value_currency: NonNullable<Item["value_currency"]>;
} => item.value !== null && item.value_currency !== null;

const unitCopper = (item: SortableItem): number =>
  hasValue(item)
    ? amountToCopper(toNonNegative(item.value), item.value_currency)
    : 0;

const stackCopper = (item: SortableItem): number =>
  hasValue(item) ? unitCopper(item) * item.quantity : 0;

export const sortInventoryItems = <T extends SortableItem>(
  items: readonly T[],
  sort: InventorySortState | null,
): T[] => {
  const copy = [...items];
  if (sort === null) {
    return copy;
  }

  const direction = sort.direction === "asc" ? 1 : -1;

  if (sort.key === "name") {
    return copy.sort(
      (a, b) =>
        direction *
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }

  if (sort.key === "quantity") {
    return copy.sort((a, b) => {
      const diff = a.quantity - b.quantity;
      return diff !== 0 ? direction * diff : compareNames(a, b);
    });
  }

  if (sort.key === "weight") {
    return copy.sort((a, b) => {
      const diff = a.weight * a.quantity - b.weight * b.quantity;
      return diff !== 0 ? direction * diff : compareNames(a, b);
    });
  }

  // Value: items without a price always sit at the bottom, independent of
  // direction, so the unpriced tail never floats to the top on a flip.
  return copy.sort((a, b) => {
    const aHasValue = hasValue(a);
    const bHasValue = hasValue(b);
    if (!aHasValue && !bHasValue) {
      return compareNames(a, b);
    }
    if (!aHasValue) {
      return 1;
    }
    if (!bHasValue) {
      return -1;
    }
    const unitDiff = unitCopper(a) - unitCopper(b);
    if (unitDiff !== 0) {
      return direction * unitDiff;
    }
    const stackDiff = stackCopper(a) - stackCopper(b);
    if (stackDiff !== 0) {
      return direction * stackDiff;
    }
    return compareNames(a, b);
  });
};
