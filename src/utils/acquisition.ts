import type { ItemAcquisition } from "@/db/repositories";
import {
  amountToBase,
  type CoinDenomination,
  type CurrencySystem,
} from "@/utils/currency";
import { parseNonNegative } from "@/utils/numbers";

export type AcquisitionChoice = "none" | "looted" | "found" | "bought";

export type AcquisitionState =
  | { kind: "none" }
  | { kind: "looted"; note: string }
  | { kind: "found"; note: string }
  | {
      kind: "bought";
      paidAmountText: string;
      paidCurrency: CoinDenomination;
      shouldDeductFromPurse: boolean;
      note: string;
    };

export type BoughtAcquisition = Extract<AcquisitionState, { kind: "bought" }>;

export const ACQUISITION_OPTIONS: readonly {
  id: AcquisitionChoice;
  label: string;
}[] = [
  { id: "none", label: "None" },
  { id: "looted", label: "Looted" },
  { id: "found", label: "Found" },
  { id: "bought", label: "Bought" },
];

export const initialAcquisitionState: AcquisitionState = { kind: "none" };

export const acquisitionSummary = (state: AcquisitionState): string =>
  ACQUISITION_OPTIONS.find((option) => option.id === state.kind)?.label ??
  "None";

export const selectAcquisitionChoice = (
  prev: AcquisitionState,
  choice: AcquisitionChoice,
  itemValue: { text: string; currency: CoinDenomination },
  primaryDenomination: CoinDenomination,
): AcquisitionState => {
  if (choice === prev.kind) {
    return prev;
  }
  if (choice === "none") {
    return { kind: "none" };
  }
  const note = prev.kind === "none" ? "" : prev.note;
  if (choice === "looted" || choice === "found") {
    return { kind: choice, note };
  }
  const trimmedValue = itemValue.text.trim();
  const hasValue = trimmedValue.length > 0;
  return {
    kind: "bought",
    paidAmountText: hasValue ? trimmedValue : "",
    paidCurrency: hasValue ? itemValue.currency : primaryDenomination,
    shouldDeductFromPurse: true,
    note,
  };
};

/** Maps the draft to the repository acquisition payload (undefined = none). */
export const toItemAcquisition = (
  state: AcquisitionState,
  system: CurrencySystem,
): ItemAcquisition | undefined => {
  if (state.kind === "none") {
    return undefined;
  }
  const note = state.note.trim() || undefined;
  if (state.kind !== "bought") {
    return { kind: state.kind, note };
  }
  const amount = parseNonNegative(state.paidAmountText);
  return {
    kind: "bought",
    amount,
    denomination: state.paidCurrency,
    deductFromPurse:
      state.shouldDeductFromPurse &&
      amountToBase(system, amount, state.paidCurrency) > 0,
    note,
  };
};
