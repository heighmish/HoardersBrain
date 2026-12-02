import { Rarity } from "@/constants/databaseTypes";
import type { Item, Tag } from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  parseClampedPositiveInt,
  parseNonNegative,
  parseOptionalNonNegative,
} from "@/utils/numbers";
import { useEffect, useReducer } from "react";

export type ExpandedSection =
  "container" | "tags" | "value" | "rarity" | "remove" | null;

export type ActionKind =
  "save" | "move" | "split" | "use" | "remove" | "transfer" | "delete";

export interface DetailState {
  name: string;
  description: string;
  quantityText: string;
  weightText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
  rarity: Rarity;
  selectedTagIds: number[];
  syncedItemQty: number;
  expanded: ExpandedSection;
}

export type DetailAction =
  | { type: "PATCH"; patch: Partial<DetailState> }
  | { type: "TOGGLE_TAG"; tagId: number }
  | { type: "SYNC_LIVE_QUANTITY"; quantity: number }
  | { type: "TOGGLE_EXPANDED"; value: Exclude<ExpandedSection, null> };

const createInitialState = ({
  item,
  initialTagIds,
}: {
  item: Item;
  initialTagIds: number[];
}): DetailState => ({
  name: item.name,
  description: item.description ?? "",
  quantityText: String(item.quantity),
  weightText: String(item.weight),
  valueText: item.value === null ? "" : String(item.value),
  valueCurrency: item.value_currency ?? "gp",
  rarity: item.rarity,
  selectedTagIds: [...initialTagIds],
  syncedItemQty: item.quantity,
  expanded: null,
});

const detailReducer = (
  state: DetailState,
  action: DetailAction,
): DetailState => {
  switch (action.type) {
    case "PATCH":
      return { ...state, ...action.patch };
    case "TOGGLE_TAG":
      return {
        ...state,
        selectedTagIds: state.selectedTagIds.includes(action.tagId)
          ? state.selectedTagIds.filter((id) => id !== action.tagId)
          : [...state.selectedTagIds, action.tagId],
      };
    case "SYNC_LIVE_QUANTITY": {
      if (state.syncedItemQty === action.quantity) {
        return state;
      }
      // Only follow live quantity updates while the field still shows the
      // value it was last synced to, so unsaved typing is never overwritten.
      return {
        ...state,
        syncedItemQty: action.quantity,
        quantityText:
          state.quantityText === String(state.syncedItemQty)
            ? String(action.quantity)
            : state.quantityText,
      };
    }
    case "TOGGLE_EXPANDED":
      return {
        ...state,
        expanded: state.expanded === action.value ? null : action.value,
      };
    default:
      return state;
  }
};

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
) => {
  const [draft, dispatch] = useReducer(
    detailReducer,
    { item, initialTagIds },
    createInitialState,
  );

  useEffect(() => {
    dispatch({ type: "SYNC_LIVE_QUANTITY", quantity: item.quantity });
  }, [item.quantity]);

  const patch = (next: Partial<DetailState>) =>
    dispatch({ type: "PATCH", patch: next });

  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const visibleSelectedTagIds = draft.selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );
  const activeSelectedTags = allTags.filter((tag) =>
    visibleSelectedTagIds.includes(tag.tag_id),
  );

  const parsedQuantity = parseClampedPositiveInt(draft.quantityText);
  const parsedWeight = parseNonNegative(draft.weightText);
  const parsedDraftValue = parseOptionalNonNegative(draft.valueText);

  const normalizedDescription =
    draft.description.trim().length === 0 ? null : draft.description.trim();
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
    draft.name.trim() !== item.name ||
    normalizedDescription !== normalizedItemDescription ||
    parsedQuantity !== item.quantity ||
    parsedWeight !== item.weight ||
    parsedDraftValue !== item.value ||
    (parsedDraftValue !== null &&
      draft.valueCurrency !== (item.value_currency ?? "gp")) ||
    draft.rarity !== item.rarity ||
    tagsDirty;

  const canUse = activeSelectedTags.some((tag) => tag.is_usable);

  return {
    draft,
    dispatch,
    patch,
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
