import { Rarity } from "@/constants/databaseTypes";
import type { Item, Tag } from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  parseClampedPositiveInt,
  parseNonNegative,
  parseOptionalNonNegative,
} from "@/utils/numbers";
import { useState } from "react";

export type ExpandedSection =
  "container" | "tags" | "value" | "rarity" | "remove" | null;

export type ActionKind =
  | "save"
  | "saveTemplate"
  | "move"
  | "split"
  | "use"
  | "remove"
  | "transfer"
  | "delete";

/**
 * Quantity is either mirroring the live item row or holding an unsaved edit.
 * A "synced" draft reads `item.quantity` directly, so live updates (use,
 * partial sell/drop, split) land without an effect or a second render pass.
 */
type QuantityDraft = { kind: "synced" } | { kind: "edited"; text: string };

/**
 * Item edit draft plus the derived values the screen and its sections read.
 * Section-local form state (container split, remove flows) lives in those
 * components. Memoization is left to React Compiler, so nothing here is
 * wrapped in `useMemo`/`useCallback`.
 */
export const useItemDetailState = (
  item: Item,
  initialTagIds: number[],
  allTags: Tag[],
  primaryDenomination: CoinDenomination,
) => {
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(item.description ?? "");
  const [quantityDraft, setQuantityDraft] = useState<QuantityDraft>({
    kind: "synced",
  });
  const [weightText, setWeightText] = useState(String(item.weight));
  const [valueText, setValueText] = useState(
    item.value === null ? "" : String(item.value),
  );
  const [valueCurrency, setValueCurrency] = useState<CoinDenomination>(
    item.value_currency ?? primaryDenomination,
  );
  const [rarity, setRarity] = useState<Rarity>(item.rarity);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>(() => [
    ...initialTagIds,
  ]);

  const quantityText =
    quantityDraft.kind === "synced"
      ? String(item.quantity)
      : quantityDraft.text;

  const setQuantityText = (text: string) => {
    setQuantityDraft(
      text === String(item.quantity)
        ? { kind: "synced" }
        : { kind: "edited", text },
    );
  };

  const toggleTag = (tagId: number) => {
    setSelectedTagIds((ids) =>
      ids.includes(tagId) ? ids.filter((id) => id !== tagId) : [...ids, tagId],
    );
  };

  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const visibleSelectedTagIds = selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );
  const activeSelectedTags = allTags.filter((tag) =>
    visibleSelectedTagIds.includes(tag.tag_id),
  );

  const parsedQuantity = parseClampedPositiveInt(quantityText);
  const parsedWeight = parseNonNegative(weightText);
  const parsedDraftValue = parseOptionalNonNegative(valueText);

  const normalizedDescription =
    description.trim().length === 0 ? null : description.trim();
  const normalizedItemDescription =
    item.description !== null && item.description.trim().length > 0
      ? item.description.trim()
      : null;
  const initialVisibleTagIds = initialTagIds
    .filter((id) => activeTagIds.has(id))
    .sort((a, b) => a - b);
  const sortedSelectedTagIds = [...visibleSelectedTagIds].sort((a, b) => a - b);
  const tagsDirty =
    initialVisibleTagIds.length !== sortedSelectedTagIds.length ||
    initialVisibleTagIds.some(
      (id, index) => id !== sortedSelectedTagIds[index],
    );

  const isDirty =
    name.trim() !== item.name ||
    normalizedDescription !== normalizedItemDescription ||
    parsedQuantity !== item.quantity ||
    parsedWeight !== item.weight ||
    parsedDraftValue !== item.value ||
    (parsedDraftValue !== null &&
      valueCurrency !== (item.value_currency ?? primaryDenomination)) ||
    rarity !== item.rarity ||
    tagsDirty;

  const canUse = activeSelectedTags.some((tag) => tag.is_usable);

  return {
    name,
    setName,
    description,
    setDescription,
    quantityText,
    setQuantityText,
    weightText,
    setWeightText,
    valueText,
    setValueText,
    valueCurrency,
    setValueCurrency,
    rarity,
    setRarity,
    toggleTag,
    visibleSelectedTagIds,
    activeSelectedTags,
    parsedQuantity,
    parsedWeight,
    parsedDraftValue,
    normalizedDescription,
    isDirty,
    canUse,
  };
};
