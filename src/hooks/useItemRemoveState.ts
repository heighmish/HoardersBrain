import type { Item } from "@/db/schema";
import { type CoinDenomination } from "@/utils/currency";
import { formatDecimal, parseClampedPositiveInt } from "@/utils/numbers";
import { type Dispatch, useEffect, useReducer } from "react";

export type RemoveKind = "sell" | "drop" | "transfer" | "delete";

export interface SellDraft {
  qtyText: string;
  amountText: string;
  currency: CoinDenomination;
  addToPurse: boolean;
  note: string;
}

export interface DropDraft {
  qtyText: string;
  note: string;
}

export interface ItemRemoveState {
  mode: RemoveKind;
  sell: SellDraft;
  drop: DropDraft;
  transferTargetId: number | null;
}

export type ItemRemoveAction =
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
  | { type: "SET_SELL_AMOUNT"; value: string }
  | { type: "SET_SELL_CURRENCY"; value: CoinDenomination }
  | { type: "SET_ADD_TO_PURSE"; value: boolean }
  | { type: "SET_SELL_NOTE"; value: string }
  | { type: "APPLY_QUICK_PRICE"; amount: string; currency: CoinDenomination }
  | { type: "SET_DROP_QTY"; value: string }
  | { type: "SET_DROP_NOTE"; value: string }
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
    case "SET_SELL_AMOUNT":
      return { ...state, sell: { ...state.sell, amountText: action.value } };
    case "SET_SELL_CURRENCY":
      return { ...state, sell: { ...state.sell, currency: action.value } };
    case "SET_ADD_TO_PURSE":
      return { ...state, sell: { ...state.sell, addToPurse: action.value } };
    case "SET_SELL_NOTE":
      return { ...state, sell: { ...state.sell, note: action.value } };
    case "APPLY_QUICK_PRICE":
      return {
        ...state,
        sell: {
          ...state.sell,
          amountText: action.amount,
          currency: action.currency,
        },
      };
    case "SET_DROP_QTY":
      return { ...state, drop: { ...state.drop, qtyText: action.value } };
    case "SET_DROP_NOTE":
      return { ...state, drop: { ...state.drop, note: action.value } };
    case "SET_TRANSFER_TARGET":
      return { ...state, transferTargetId: action.characterId };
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
    default:
      return state;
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
