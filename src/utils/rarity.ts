/**
 * Pure rules for a character's rarity tiers: validation, ordering, template
 * name resolution and usage counts. Repositories apply them inside a
 * transaction; nothing here touches the database.
 */

import {
  isRarityColorKey,
  MAX_RARITY_NAME_LENGTH,
  type RarityColorKey,
} from "@/constants/rarity";
import type { Item, RarityDefinition, Storage } from "@/db/schema";

/** Copy shown when the character's rarities fail to load. */
export const RARITY_LOAD_ERROR = "Failed to load rarities";

export type RarityFormInput = { name: string; color: string };

export type RarityValidationError =
  | { code: "name_required" }
  | { code: "name_too_long" }
  | { code: "name_taken" }
  | { code: "color_invalid" }
  | { code: "not_found" }
  | { code: "invalid_order" };

export const validateRarityInput = (
  existing: readonly Pick<RarityDefinition, "rarity_id" | "name">[],
  editingId: number | null,
  input: RarityFormInput,
):
  | { ok: true; name: string; color: RarityColorKey }
  | { ok: false; error: RarityValidationError } => {
  const name = input.name.trim();
  if (name.length === 0) {
    return { ok: false, error: { code: "name_required" } };
  }
  if (name.length > MAX_RARITY_NAME_LENGTH) {
    return { ok: false, error: { code: "name_too_long" } };
  }
  const lowerName = name.toLowerCase();
  const taken = existing.some(
    (rarity) =>
      rarity.rarity_id !== editingId &&
      rarity.name.trim().toLowerCase() === lowerName,
  );
  if (taken) {
    return { ok: false, error: { code: "name_taken" } };
  }
  if (!isRarityColorKey(input.color)) {
    return { ok: false, error: { code: "color_invalid" } };
  }
  return { ok: true, name, color: input.color };
};

/** Moves one id; returns `ids` itself when nothing would change. */
export const reorderRarityIds = (
  ids: readonly number[],
  fromIndex: number,
  toIndex: number,
): number[] => {
  const moved = Number.isInteger(fromIndex) ? ids[fromIndex] : undefined;
  if (moved === undefined || !Number.isInteger(toIndex)) {
    return ids as number[];
  }
  const target = Math.min(Math.max(toIndex, 0), ids.length - 1);
  if (target === fromIndex) {
    return ids as number[];
  }
  const next = ids.filter((_, index) => index !== fromIndex);
  next.splice(target, 0, moved);
  return next;
};

/** Keyed by trimmed lowercase name; the first tier in `rarities` order wins. */
export const indexRaritiesByLowerName = <
  T extends Pick<RarityDefinition, "name">,
>(
  rarities: readonly T[],
): ReadonlyMap<string, T> => {
  const byLowerName = new Map<string, T>();
  for (const rarity of rarities) {
    const key = rarity.name.trim().toLowerCase();
    if (!byLowerName.has(key)) {
      byLowerName.set(key, rarity);
    }
  }
  return byLowerName;
};

/** Matches a template's free-text rarity to a character tier by name. */
export const resolveTemplateRarity = <T extends Pick<RarityDefinition, "name">>(
  templateRarity: string | null,
  byLowerName: ReadonlyMap<string, T>,
): T | null => {
  const key = templateRarity?.trim().toLowerCase();
  if (key === undefined || key.length === 0) {
    return null;
  }
  return byLowerName.get(key) ?? null;
};

/**
 * Counts tier usage among active rows. Pass only active containers: items in a
 * soft-deleted container are not counted.
 */
export const countRarityUsage = (
  rarityId: number,
  activeItems: readonly Pick<Item, "rarity_id" | "storage_location_id">[],
  activeContainers: readonly Pick<
    Storage,
    "storage_location_id" | "rarity_id"
  >[],
): { itemCount: number; containerCount: number } => {
  const activeContainerIds = new Set<number>();
  let containerCount = 0;
  for (const container of activeContainers) {
    activeContainerIds.add(container.storage_location_id);
    if (container.rarity_id === rarityId) {
      containerCount += 1;
    }
  }
  let itemCount = 0;
  for (const item of activeItems) {
    if (
      item.rarity_id === rarityId &&
      activeContainerIds.has(item.storage_location_id)
    ) {
      itemCount += 1;
    }
  }
  return { itemCount, containerCount };
};
