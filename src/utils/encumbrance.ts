import { formatDecimal } from "@/utils/numbers";

export type EncumbranceTone = "success" | "warning" | "error";

export const determineEncumbranceTone = (
  carrying: number,
  maxEncumbrance: number,
): EncumbranceTone => {
  if (maxEncumbrance <= 0) {
    return carrying > 0 ? "error" : "success";
  }
  if (carrying >= maxEncumbrance * 1.5) {
    return "error";
  }
  if (carrying >= maxEncumbrance) {
    return "warning";
  }
  return "success";
};

export const formatWeight = (value: number): string => formatDecimal(value);

const rawEncumbranceRatio = (
  carrying: number,
  maxEncumbrance: number,
): number => {
  if (maxEncumbrance <= 0) {
    return carrying > 0 ? 1 : 0;
  }
  return Math.max(0, carrying) / maxEncumbrance;
};

export const calculateEncumbrancePercent = (
  carrying: number,
  maxEncumbrance: number,
): number => Math.round(rawEncumbranceRatio(carrying, maxEncumbrance) * 100);

export const calculateEncumbranceFillRatio = (
  carrying: number,
  maxEncumbrance: number,
): number => Math.min(1, rawEncumbranceRatio(carrying, maxEncumbrance));

export interface EncumbranceItemLike {
  storage_location_id: number;
  weight: number;
  quantity: number;
}

export interface EncumbranceContainerLike {
  storage_location_id: number;
  weight: number;
  carrying: boolean;
  is_fixed_weight: boolean;
}

export const sumCarriedWeight = (
  items: readonly EncumbranceItemLike[],
  containers: readonly EncumbranceContainerLike[],
): number => {
  const containerById = new Map<number, EncumbranceContainerLike>(
    containers.map((container) => [container.storage_location_id, container]),
  );
  const carriedItemsWeight = items.reduce((total, item) => {
    const storage = containerById.get(item.storage_location_id);
    if (storage === undefined || !storage.carrying || storage.is_fixed_weight) {
      return total;
    }
    return total + item.weight * item.quantity;
  }, 0);
  const containerWeight = containers.reduce(
    (total, container) =>
      container.carrying ? total + container.weight : total,
    0,
  );
  return carriedItemsWeight + containerWeight;
};
