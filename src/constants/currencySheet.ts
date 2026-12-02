import type { useTheme } from "@/stores/ThemeContext";
import type { CoinDenomination, CoinPurse } from "@/utils/currency";

export type CurrencyMode = "spend" | "receive" | "edit";

export type TransactionDirection = Exclude<CurrencyMode, "edit">;

export interface CoinTxDraft {
  amountText: string;
  currency: CoinDenomination;
  note: string;
}

export const MODE_OPTIONS: readonly {
  id: CurrencyMode;
  label: string;
  testID: string;
}[] = [
  { id: "spend", label: "Spend", testID: "currency-mode-spend" },
  { id: "receive", label: "Receive", testID: "currency-mode-receive" },
  { id: "edit", label: "Edit", testID: "currency-mode-edit" },
];

export const TRANSACTION_COPY: Record<
  TransactionDirection,
  {
    previewLabel: string;
    notePlaceholder: string;
    actionVerb: string;
    failureMessage: string;
  }
> = {
  spend: {
    previewLabel: "After spending",
    notePlaceholder: "Reason / service (optional)",
    actionVerb: "Spend",
    failureMessage: "Failed to spend currency.",
  },
  receive: {
    previewLabel: "After receiving",
    notePlaceholder: "Source (optional)",
    actionVerb: "Receive",
    failureMessage: "Failed to receive currency.",
  },
};

export const EDIT_COIN_ROWS: readonly (readonly {
  unit: CoinDenomination;
  key: keyof CoinPurse;
  label: string;
}[])[] = [
  [
    { unit: "pp", key: "platinum", label: "Platinum" },
    { unit: "gp", key: "gold", label: "Gold" },
  ],
  [
    { unit: "sp", key: "silver", label: "Silver" },
    { unit: "cp", key: "copper", label: "Copper" },
  ],
];

type Theme = ReturnType<typeof useTheme>;

/** Shared field shell for the currency sheet's amount and note inputs. */
export const currencySheetInputStyle = (theme: Theme) => ({
  backgroundColor: theme.colors.background,
  minHeight: theme.layout.touchMin,
  paddingVertical: theme.spacing.xs,
  textAlignVertical: "center" as const,
});
