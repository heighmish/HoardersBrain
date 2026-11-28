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
  formatCoinAmount,
} from "@/utils/currency";
import { parseLedgerTimestamp } from "@/utils/ledger";
import { NonNegativeNumber } from "@/utils/numbers";
import { and, desc, eq, isNull } from "drizzle-orm";

export type RepositoryTransaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];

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

export const trimmedNoteOrNull = (note?: string): string | null => {
  const trimmed = note?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
};

const noteSuffix = (note: string | null): string =>
  note === null ? "" : ` — ${note}`;

interface CurrencyTransactionInput {
  amount: NonNegativeNumber;
  denomination: CoinDenomination;
  note?: string;
}

const loadActivePurse = (
  tx: RepositoryTransaction,
  characterId: number,
): CoinPurse => {
  const character = tx
    .select()
    .from(charactersTable)
    .where(
      and(
        eq(charactersTable.character_id, characterId),
        isNull(charactersTable.deleted_at),
      ),
    )
    .get();
  if (character === undefined) {
    throw new Error("Character not found");
  }
  return {
    platinum: character.platinum,
    gold: character.gold,
    silver: character.silver,
    copper: character.copper,
  };
};

export const spendCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
): Promise<void> => {
  const costCp = amountToCopper(input.amount, input.denomination);
  if (costCp <= 0) {
    return;
  }

  await db.transaction((tx) => {
    const purse = loadActivePurse(tx, characterId);
    const result = deductFromPurse(purse, input.amount, input.denomination);
    if (result.status === "insufficient") {
      throw new Error("Insufficient funds");
    }

    tx.update(charactersTable)
      .set(result.nextPurse)
      .where(eq(charactersTable.character_id, characterId))
      .run();

    const note = trimmedNoteOrNull(input.note);
    insertLedgerEntryInTransaction(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: "currency_spent",
      copper_delta: -costCp,
      note,
      message: `Spent ${formatCoinAmount(input.amount, input.denomination)}${noteSuffix(note)}`,
    });
  });
};

export const receiveCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
): Promise<void> => {
  const addCp = amountToCopper(input.amount, input.denomination);
  if (addCp <= 0) {
    return;
  }

  await db.transaction((tx) => {
    const purse = loadActivePurse(tx, characterId);
    const nextPurse = creditPurse(purse, input.amount, input.denomination);

    tx.update(charactersTable)
      .set(nextPurse)
      .where(eq(charactersTable.character_id, characterId))
      .run();

    const note = trimmedNoteOrNull(input.note);
    insertLedgerEntryInTransaction(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: "currency_received",
      copper_delta: addCp,
      note,
      message: `Received ${formatCoinAmount(input.amount, input.denomination)}${noteSuffix(note)}`,
    });
  });
};

export interface CharacterLedgerEntry {
  ledger_id: number;
  message: string;
  kind: LedgerKind;
  event_type: LedgerEventType | null;
  item_id: number | null;
  storage_location_id: number | null;
  quantity_delta: number | null;
  copper_delta: number | null;
  note: string | null;
  timestamp: string | null;
  at: Date | null;
}

export const listCharacterLedger = async (
  db: AppDatabase,
  characterId: number,
  limit = 200,
): Promise<CharacterLedgerEntry[]> => {
  const rows = await db
    .select()
    .from(ledgerTable)
    .where(eq(ledgerTable.character_id, characterId))
    .orderBy(desc(ledgerTable.ledger_id))
    .limit(limit);
  return rows.map((row) => ({
    ...row,
    at: parseLedgerTimestamp(row.timestamp),
  }));
};
