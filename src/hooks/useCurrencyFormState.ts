import type { CurrencyDefinition } from "@/db/schema";
import {
  describeCoinRate,
  type RateDirection,
} from "@/utils/currencyDefinitions";
import { type Dispatch, useReducer } from "react";

interface CurrencyFormState {
  name: string;
  abbreviation: string;
  countText: string;
  direction: RateDirection;
  referenceCurrencyId: number | null;
}

export type CurrencyFormAction =
  | { type: "SET_NAME"; value: string }
  | { type: "SET_ABBREVIATION"; value: string }
  | { type: "SET_COUNT"; value: string }
  | { type: "TOGGLE_DIRECTION" }
  | { type: "SET_REFERENCE"; value: number };

interface CurrencyFormInitial {
  definitions: readonly CurrencyDefinition[];
  editing: CurrencyDefinition | null;
}

const createCurrencyFormState = ({
  definitions,
  editing,
}: CurrencyFormInitial): CurrencyFormState => {
  if (editing !== null) {
    const rate = describeCoinRate(definitions, editing.currency_id);
    return {
      name: editing.name,
      abbreviation: editing.abbreviation,
      countText: rate === null ? "" : String(rate.count),
      direction: rate?.direction ?? "each",
      referenceCurrencyId: rate?.referenceCurrencyId ?? null,
    };
  }

  // Definitions arrive largest to smallest.
  const smallest = definitions[definitions.length - 1];
  return {
    name: "",
    abbreviation: "",
    countText: "",
    direction: "each",
    referenceCurrencyId: smallest?.currency_id ?? null,
  };
};

const currencyFormReducer = (
  state: CurrencyFormState,
  action: CurrencyFormAction,
): CurrencyFormState => {
  switch (action.type) {
    case "SET_NAME":
      return state.name === action.value
        ? state
        : { ...state, name: action.value };
    case "SET_ABBREVIATION":
      return state.abbreviation === action.value
        ? state
        : { ...state, abbreviation: action.value };
    case "SET_COUNT":
      return state.countText === action.value
        ? state
        : { ...state, countText: action.value };
    case "TOGGLE_DIRECTION":
      return {
        ...state,
        direction: state.direction === "each" ? "per" : "each",
      };
    case "SET_REFERENCE":
      return state.referenceCurrencyId === action.value
        ? state
        : { ...state, referenceCurrencyId: action.value };
  }
};

export const useCurrencyFormState = (
  initial: CurrencyFormInitial,
): [CurrencyFormState, Dispatch<CurrencyFormAction>] =>
  useReducer(currencyFormReducer, initial, createCurrencyFormState);
