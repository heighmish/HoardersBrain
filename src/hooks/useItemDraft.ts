import type { Rarity } from "@/constants/databaseTypes";
import type { AttributeDefinition, Tag } from "@/db/schema";
import {
  AttributeValue,
  buildItemPropertiesPayload,
  getItemAttributeValue,
  ItemAttributeValues,
} from "@/utils/attributes";
import type { CoinDenomination } from "@/utils/currency";
import { parseNonNegative, parseOptionalNonNegative } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { useState } from "react";

/** Text fields shared by the item edit and create drafts. */
export interface ItemDraftText {
  name: string;
  description: string;
  weightText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
  rarity: Rarity;
}

interface UseItemDraftOptions {
  initialDraft: ItemDraftText;
  allTags: readonly Tag[];
  defaultTagIds: readonly number[];
  allAttributes?: readonly AttributeDefinition[];
  initialProperties?: ItemAttributeValues | null;
}

const NO_ATTRIBUTES: readonly AttributeDefinition[] = [];

/**
 * Draft text, its single parsed payload, and the tag and attribute selections
 * shared by the item detail and create-item screens.
 *
 * Tag and attribute selections stay live-derived from `defaultTagIds` and
 * `initialProperties` until the user edits them, so defaults that resolve
 * after the first render (when tags are still empty) still apply.
 * Memoization is left to React Compiler, so nothing here is wrapped in
 * `useMemo`/`useCallback`.
 */
export const useItemDraft = ({
  initialDraft,
  allTags,
  defaultTagIds,
  allAttributes = NO_ATTRIBUTES,
  initialProperties = null,
}: UseItemDraftOptions) => {
  const [draft, setDraft] = useState(initialDraft);
  const [tagSelection, setTagSelection] = useState<number[] | null>(null);
  const [attributeEdits, setAttributeEdits] = useState<Readonly<
    Record<number, AttributeValue | null>
  > | null>(null);

  const patch = (next: Partial<ItemDraftText>) =>
    setDraft((prev) =>
      (Object.keys(next) as (keyof ItemDraftText)[]).every(
        (key) => prev[key] === next[key],
      )
        ? prev
        : { ...prev, ...next },
    );

  const attributeValues: Record<number, AttributeValue | null> = {};
  for (const definition of allAttributes) {
    const edited = attributeEdits?.[definition.attribute_id];
    attributeValues[definition.attribute_id] =
      edited !== undefined
        ? edited
        : getItemAttributeValue(initialProperties, definition);
  }

  const value = parseOptionalNonNegative(draft.valueText);
  const parsed = {
    name: draft.name.trim(),
    description: trimmedOrNull(draft.description),
    weight: parseNonNegative(draft.weightText),
    rarity: draft.rarity,
    value,
    value_currency: value === null ? null : draft.valueCurrency,
    properties:
      attributeEdits === null
        ? initialProperties
        : buildItemPropertiesPayload(
            attributeValues,
            allAttributes,
            initialProperties,
          ),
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

  const setAttribute = (attributeId: number, next: AttributeValue | null) =>
    setAttributeEdits((prev) =>
      prev !== null && attributeId in prev && prev[attributeId] === next
        ? prev
        : { ...prev, [attributeId]: next },
    );

  return {
    draft,
    patch,
    parsed,
    selectedTagIds,
    selectedTags,
    toggleTag,
    attributeValues,
    setAttribute,
  };
};
