import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  charactersTable,
  LedgerEventType,
  LedgerKind,
  ledgerTable,
} from "@/db/schema";
import {
  amountToCopper,
  CoinDenomination,
  CoinPurse,
  creditPurse,
  deductFromPurse,
  formatCopperInDenomination,
  toCoinPurse,
} from "@/utils/currency";
import { NonNegativeNumber } from "@/utils/numbers";
import { eq } from "drizzle-orm";
import {
  requireActiveCharacterInTx,
  trimmedOrNull,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

export type { RepositoryTransaction } from "./txHelpers";

export interface LedgerEntryInput {
  character_id: number;
  message: string;
  kind: LedgerKind;
  event_type: LedgerEventType;
  item_id?: number | null;
  storage_location_id?: number | null;
  quantity_delta?: number | null;
  copper_delta?: number | null;
  note?: string | null;
}

export const insertLedgerEntryInTransaction = (
  tx: RepositoryTransaction,
  entry: LedgerEntryInput,
): void => {
  tx.insert(ledgerTable).values(entry).run();
};

export const trimmedNoteOrNull = (note?: string): string | null =>
  trimmedOrNull(note);

export const formatNoteSuffix = (note?: string | null): string => {
  const trimmed = trimmedOrNull(note);
  return trimmed === null ? "" : ` — ${trimmed}`;
};

interface CurrencyTransactionInput {
  amount: NonNegativeNumber;
  denomination: CoinDenomination;
  note?: string;
}

type CurrencyTransactionMode = "spend" | "receive";

const applyCurrencyTransaction = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
  mode: CurrencyTransactionMode,
): Promise<void> => {
  const deltaCp = amountToCopper(input.amount, input.denomination);
  if (deltaCp <= 0) {
    return;
  }

  await db.transaction((tx) => {
    const purse = toCoinPurse(requireActiveCharacterInTx(tx, characterId));

    let nextPurse: CoinPurse;
    if (mode === "spend") {
      const result = deductFromPurse(purse, input.amount, input.denomination);
      if (result.status === "insufficient") {
        throw new Error("Insufficient funds");
      }
      nextPurse = result.nextPurse;
    } else {
      nextPurse = creditPurse(purse, input.amount, input.denomination);
    }

    tx.update(charactersTable)
      .set(nextPurse)
      .where(eq(charactersTable.character_id, characterId))
      .run();

    const note = trimmedNoteOrNull(input.note);
    const amount = formatCopperInDenomination(deltaCp, input.denomination);
    insertLedgerEntryInTransaction(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: mode === "spend" ? "currency_spent" : "currency_received",
      copper_delta: mode === "spend" ? -deltaCp : deltaCp,
      note,
      message:
        mode === "spend"
          ? `Spent ${amount}${formatNoteSuffix(note)}`
          : `Received ${amount}${formatNoteSuffix(note)}`,
    });
  });
};

export const spendCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
): Promise<void> => {
  await applyCurrencyTransaction(db, characterId, input, "spend");
};

export const receiveCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
): Promise<void> => {
  await applyCurrencyTransaction(db, characterId, input, "receive");
};
