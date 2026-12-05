import type { CoinDenomination, CurrencySystem } from "@/utils/currency";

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

export interface EditCoin {
  unit: CoinDenomination;
  label: string;
}

export interface EditCoinRows {
  /** Coins per full row; a shorter last row is padded with spacers. */
  columns: number;
  rows: readonly (readonly EditCoin[])[];
}

// Coin count → columns: 1–3 fit one row, 4 is the 2×2 5e grid, and wider
// sets cap at three so boxes keep a usable input width.
const columnsForCount = (count: number): number => {
  if (count <= 3) {
    return Math.max(1, count);
  }
  return count === 4 ? 2 : 3;
};

/** Definition rows in display order, laid out by coin count. */
export const buildEditCoinRows = (system: CurrencySystem): EditCoinRows => {
  const columns = columnsForCount(system.definitions.length);
  const rows: EditCoin[][] = [];
  for (let index = 0; index < system.definitions.length; index += columns) {
    rows.push(
      system.definitions.slice(index, index + columns).map((definition) => ({
        unit: definition.abbreviation,
        label: definition.name,
      })),
    );
  }
  return { columns, rows };
};
