import type { Item } from "@/db/schema";
import { type CoinDenomination } from "@/utils/currency";
import { formatDecimal, parseClampedPositiveInt } from "@/utils/numbers";
import { type Dispatch, useEffect, useReducer } from "react";

export type RemoveKind = "sell" | "drop" | "transfer" | "delete";

interface SellDraft {
  qtyText: string;
  amountText: string;
  currency: CoinDenomination;
  addToPurse: boolean;
  note: string;
}

interface DropDraft {
  qtyText: string;
  note: string;
}

interface ItemRemoveState {
  mode: RemoveKind;
  sell: SellDraft;
  drop: DropDraft;
  transferTargetId: number | null;
}

type ItemRemoveAction =
  | {
      type: "OPEN_PREFILL";
      effectiveMode: RemoveKind;
      draftValue: number | null;
      draftValueCurrency: CoinDenomination;
      maxQuantity: number;
    }
  | {
      type: "SELECT_MODE";
      mode: RemoveKind;
      draftValue: number | null;
      draftValueCurrency: CoinDenomination;
      maxQuantity: number;
    }
  | {
      type: "SET_SELL_QTY";
      value: string;
      unitValue: number | null;
      maxQuantity: number;
    }
  | { type: "PATCH_SELL"; patch: Partial<Omit<SellDraft, "qtyText">> }
  | { type: "PATCH_DROP"; patch: Partial<DropDraft> }
  | { type: "SET_TRANSFER_TARGET"; characterId: number }
  | { type: "RESET_SELL" }
  | { type: "RESET_DROP" }
  | { type: "SYNC_QUANTITY"; quantity: number };

const createInitialState = (
  item: Item,
  primaryDenomination: CoinDenomination,
): ItemRemoveState => ({
  mode: "sell",
  sell: {
    qtyText: "1",
    amountText: "",
    currency: item.value_currency ?? primaryDenomination,
    addToPurse: true,
    note: "",
  },
  drop: {
    qtyText: "1",
    note: "",
  },
  transferTargetId: null,
});

const clampToMax = (text: string, max: number) =>
  Number.parseInt(text, 10) > max ? String(max) : text;

const applyPatch = <T extends object>(
  current: T,
  patch: NoInfer<Partial<T>>,
): T | null => {
  const keys = Object.keys(patch) as (keyof T)[];
  if (keys.every((key) => current[key] === patch[key])) {
    return null;
  }
  return { ...current, ...patch };
};

const prefillSellDraft = (
  sell: SellDraft,
  draftValue: number | null,
  draftValueCurrency: CoinDenomination,
  maxQuantity: number,
): SellDraft => {
  if (
    sell.amountText.trim().length > 0 ||
    draftValue === null ||
    draftValue <= 0
  ) {
    return sell;
  }
  const quantity = parseClampedPositiveInt(sell.qtyText, maxQuantity);
  return {
    ...sell,
    amountText: formatDecimal(draftValue * quantity),
    currency: draftValueCurrency,
  };
};

const removeReducer = (
  state: ItemRemoveState,
  action: ItemRemoveAction,
): ItemRemoveState => {
  switch (action.type) {
    case "OPEN_PREFILL": {
      if (action.effectiveMode !== "sell") {
        return state;
      }
      const sell = prefillSellDraft(
        state.sell,
        action.draftValue,
        action.draftValueCurrency,
        action.maxQuantity,
      );
      return sell === state.sell ? state : { ...state, sell };
    }
    case "SELECT_MODE": {
      const sell =
        action.mode === "sell"
          ? prefillSellDraft(
              state.sell,
              action.draftValue,
              action.draftValueCurrency,
              action.maxQuantity,
            )
          : state.sell;
      if (state.mode === action.mode && sell === state.sell) {
        return state;
      }
      return { ...state, mode: action.mode, sell };
    }
    case "SET_SELL_QTY": {
      const unitValue =
        action.unitValue !== null && action.unitValue > 0
          ? action.unitValue
          : null;
      const previousQty = parseClampedPositiveInt(
        state.sell.qtyText,
        action.maxQuantity,
      );
      const nextQty = parseClampedPositiveInt(action.value, action.maxQuantity);
      const trimmedAmount = state.sell.amountText.trim();
      let nextAmount = state.sell.amountText;
      if (unitValue !== null) {
        // Keep quick-picked (100% or 50%) prices in step with quantity without
        // overwriting a custom price the user typed themselves.
        for (const ratio of [1, 0.5] as const) {
          if (
            trimmedAmount === formatDecimal(unitValue * previousQty * ratio)
          ) {
            nextAmount = formatDecimal(unitValue * nextQty * ratio);
            break;
          }
        }
      }
      return {
        ...state,
        sell: { ...state.sell, qtyText: action.value, amountText: nextAmount },
      };
    }
    case "PATCH_SELL": {
      const next = applyPatch(state.sell, action.patch);
      return next === null ? state : { ...state, sell: next };
    }
    case "PATCH_DROP": {
      const next = applyPatch(state.drop, action.patch);
      return next === null ? state : { ...state, drop: next };
    }
    case "SET_TRANSFER_TARGET":
      return state.transferTargetId === action.characterId
        ? state
        : { ...state, transferTargetId: action.characterId };
    case "RESET_SELL":
      return {
        ...state,
        sell: { ...state.sell, qtyText: "1", amountText: "", note: "" },
      };
    case "RESET_DROP":
      return {
        ...state,
        drop: { ...state.drop, qtyText: "1", note: "" },
      };
    case "SYNC_QUANTITY": {
      // Keep the fields in range when the live stack shrinks under them.
      const maxQty = action.quantity > 1 ? action.quantity : 1;
      const sellQtyText = clampToMax(state.sell.qtyText, maxQty);
      const dropQtyText = clampToMax(state.drop.qtyText, maxQty);
      if (
        sellQtyText === state.sell.qtyText &&
        dropQtyText === state.drop.qtyText
      ) {
        return state;
      }
      return {
        ...state,
        sell: { ...state.sell, qtyText: sellQtyText },
        drop: { ...state.drop, qtyText: dropQtyText },
      };
    }
  }
};

export const useItemRemoveState = (
  item: Item,
  primaryDenomination: CoinDenomination,
): [ItemRemoveState, Dispatch<ItemRemoveAction>] => {
  const [state, dispatch] = useReducer(removeReducer, item, (initialItem) =>
    createInitialState(initialItem, primaryDenomination),
  );

  useEffect(() => {
    dispatch({ type: "SYNC_QUANTITY", quantity: item.quantity });
  }, [item.quantity]);

  return [state, dispatch];
};
