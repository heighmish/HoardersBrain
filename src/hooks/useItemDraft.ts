import type { Tag } from "@/db/schema";
import type { CoinDenomination } from "@/utils/currency";
import { parseNonNegative, parseOptionalNonNegative } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { useState } from "react";

/** Text fields shared by the item edit and create drafts. */
export interface ItemDraftText<TRarity = number | null> {
  name: string;
  description: string;
  weightText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
  rarity: TRarity;
}

interface UseItemDraftOptions<TRarity> {
  initialDraft: ItemDraftText<TRarity>;
  allTags: readonly Tag[];
  defaultTagIds: readonly number[];
}

/**
 * Draft text, its single parsed payload, and the tag selection shared by the
 * item detail and create-item screens.
 *
 * A tag selection stays live-derived from `defaultTagIds` until the user
 * toggles a chip, so template defaults that resolve after the first render
 * (when tags are still empty) still apply. Memoization is left to React
 * Compiler, so nothing here is wrapped in `useMemo`/`useCallback`.
 */
export const useItemDraft = <TRarity = number | null>({
  initialDraft,
  allTags,
  defaultTagIds,
}: UseItemDraftOptions<TRarity>) => {
  const [draft, setDraft] = useState(initialDraft);
  const [tagSelection, setTagSelection] = useState<number[] | null>(null);

  const patch = (next: Partial<ItemDraftText<TRarity>>) =>
    setDraft((prev) =>
      (Object.keys(next) as (keyof ItemDraftText<TRarity>)[]).every(
        (key) => prev[key] === next[key],
      )
        ? prev
        : { ...prev, ...next },
    );

  const value = parseOptionalNonNegative(draft.valueText);
  const parsed = {
    name: draft.name.trim(),
    description: trimmedOrNull(draft.description),
    weight: parseNonNegative(draft.weightText),
    rarity: draft.rarity,
    value,
    value_currency: value === null ? null : draft.valueCurrency,
  };

  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const selection: readonly number[] = tagSelection ?? defaultTagIds;
  const selectedTagIds = selection.filter((id) => activeTagIds.has(id));
  const selectedTags = allTags.filter((tag) =>
    selectedTagIds.includes(tag.tag_id),
  );

  const toggleTag = (tagId: number) =>
    setTagSelection((prev) => {
      const current = prev ?? defaultTagIds;
      return current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId];
    });

  return { draft, patch, parsed, selectedTagIds, selectedTags, toggleTag };
};
