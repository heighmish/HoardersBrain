import type {
  CoinTxDraft,
  CurrencyMode,
  TransactionDirection,
} from "@/constants/currencySheet";
import type {
  CoinDenomination,
  CoinPurse,
  CurrencySystem,
} from "@/utils/currency";
import { DEFAULT_DENOMINATION } from "@/utils/currency";
import { toNonNegativeInt } from "@/utils/numbers";
import { type Dispatch, useReducer } from "react";

export interface CurrencySheetInitial {
  purse: CoinPurse;
  system: CurrencySystem;
}

export interface CurrencySheetState {
  mode: CurrencyMode;
  spend: CoinTxDraft;
  receive: CoinTxDraft;
  editDraft: Record<CoinDenomination, string>;
  editNote: string;
}

export type CurrencySheetAction =
  | { type: "SET_MODE"; value: CurrencyMode }
  | {
      type: "SET_TRANSACTION";
      direction: TransactionDirection;
      patch: Partial<CoinTxDraft>;
    }
  | {
      type: "SET_EDIT_COIN";
      currency: CoinDenomination;
      value: string;
    }
  | { type: "SET_EDIT_NOTE"; value: string };

const createDraft = (): CoinTxDraft => ({
  amountText: "",
  currency: DEFAULT_DENOMINATION,
  note: "",
});

const createInitialState = ({
  purse,
  system,
}: CurrencySheetInitial): CurrencySheetState => ({
  mode: "spend",
  spend: createDraft(),
  receive: createDraft(),
  editDraft: Object.fromEntries(
    system.definitions.map(({ abbreviation }) => [
      abbreviation,
      String(toNonNegativeInt(purse[abbreviation] ?? 0)),
    ]),
  ),
  editNote: "",
});

const currencyReducer = (
  state: CurrencySheetState,
  action: CurrencySheetAction,
): CurrencySheetState => {
  switch (action.type) {
    case "SET_MODE":
      return { ...state, mode: action.value };
    case "SET_TRANSACTION": {
      const nextDraft = {
        ...state[action.direction],
        ...action.patch,
      };
      return {
        ...state,
        [action.direction]: nextDraft,
      };
    }
    case "SET_EDIT_COIN":
      return {
        ...state,
        editDraft: {
          ...state.editDraft,
          [action.currency]: action.value,
        },
      };
    case "SET_EDIT_NOTE":
      return { ...state, editNote: action.value };
    default:
      return state;
  }
};

export const useCurrencySheetState = (
  initial: CurrencySheetInitial,
): [CurrencySheetState, Dispatch<CurrencySheetAction>] =>
  useReducer(currencyReducer, initial, createInitialState);
