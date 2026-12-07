import type { CoinDenomination } from "@/utils/currency";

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
