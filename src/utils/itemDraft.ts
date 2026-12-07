import type { Rarity } from "@/constants/databaseTypes";
import type { Tag } from "@/db/schema";
import type { CoinDenomination } from "@/utils/currency";
import { parseNonNegative, parseOptionalNonNegative } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";

/** Text fields shared by the item edit and create drafts. */
export interface ItemDraftText {
  name: string;
  description: string;
  weightText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
  rarity: Rarity;
}

/** Normalizes a draft's text fields into persisted item values. */
export const parseItemDraft = (draft: ItemDraftText) => {
  const value = parseOptionalNonNegative(draft.valueText);
  return {
    name: draft.name.trim(),
    description: trimmedOrNull(draft.description),
    weight: parseNonNegative(draft.weightText),
    rarity: draft.rarity,
    value,
    value_currency: value === null ? null : draft.valueCurrency,
  };
};

/** Shapes a parsed draft for template comparison and persistence. */
export const toTemplateDraft = (
  parsed: ReturnType<typeof parseItemDraft>,
  tagNames: readonly string[],
) => ({ ...parsed, tagNames });

/** Adds an id when absent, removes it when present. */
export const toggleId = (ids: readonly number[], id: number): number[] =>
  ids.includes(id) ? ids.filter((existing) => existing !== id) : [...ids, id];

/** Keeps only selected ids that still resolve to an active tag. */
export const selectVisibleTags = (
  allTags: readonly Tag[],
  selectedIds: readonly number[],
): { ids: number[]; tags: Tag[] } => {
  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const ids = selectedIds.filter((id) => activeTagIds.has(id));
  return { ids, tags: allTags.filter((tag) => ids.includes(tag.tag_id)) };
};

/** Disclosure summary for the item value row. */
export const formatItemValueSummary = (
  valueText: string,
  valueCurrency: CoinDenomination,
): { summary: string; highlighted: boolean } => {
  const trimmed = valueText.trim();
  return trimmed.length > 0
    ? { summary: `${trimmed} ${valueCurrency}`, highlighted: true }
    : { summary: "Add", highlighted: false };
};
