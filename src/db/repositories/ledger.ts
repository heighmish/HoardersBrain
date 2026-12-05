import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Item } from "@/db/schema";
import { LedgerEventType, LedgerKind, ledgerTable } from "@/db/schema";
import {
  amountToBase,
  CoinDenomination,
  CoinPurse,
  creditPurse,
  deductFromPurse,
  formatBaseInDenomination,
  formatCoinAmount,
} from "@/utils/currency";
import { NonNegativeNumber } from "@/utils/numbers";
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { loadWalletInTx, writePurseInTx } from "./currencies";
import { requireActiveCharacterInTx, trimmedOrNull } from "./txHelpers";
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
  value_delta?: number | null;
  note?: string | null;
}

export const insertLedgerEntryInTransaction = (
  tx: RepositoryTransaction,
  entry: LedgerEntryInput,
): void => {
  tx.insert(ledgerTable).values(entry).run();
};

const ITEM_USE_COALESCE_WINDOW_SQL = sql`datetime('now', '-30 minutes')`;

/**
 * Folds a quick-use into the character's single newest ledger row when it is
 * an uninterrupted `item_used` for the same item/container within the rolling
 * 30-minute window (updating its timestamp to `CURRENT_TIMESTAMP`).
 * Returns `true` when updated in place, `false` when the caller should insert.
 */
export const tryCoalesceItemUseInTx = (
  tx: RepositoryTransaction,
  item: Pick<Item, "character_id" | "item_id" | "storage_location_id" | "name">,
): boolean => {
  const latestLedgerId = sql`(
    SELECT ${ledgerTable.ledger_id}
    FROM ${ledgerTable}
    WHERE ${ledgerTable.character_id} = ${item.character_id}
    ORDER BY ${ledgerTable.timestamp} DESC, ${ledgerTable.ledger_id} DESC
    LIMIT 1
  )`;

  const result = tx
    .update(ledgerTable)
    .set({
      quantity_delta: sql`${ledgerTable.quantity_delta} - 1`,
      message: sql`'Used ' || ${item.name} || ' x' || (1 - ${ledgerTable.quantity_delta})`,
      timestamp: sql`CURRENT_TIMESTAMP`,
    })
    .where(
      and(
        eq(ledgerTable.ledger_id, latestLedgerId),
        eq(ledgerTable.event_type, "item_used"),
        eq(ledgerTable.item_id, item.item_id),
        eq(ledgerTable.storage_location_id, item.storage_location_id),
        isNull(ledgerTable.note),
        lt(ledgerTable.quantity_delta, 0),
        // Avoid rewriting history if the item was renamed between uses.
        sql`${ledgerTable.message} = CASE
          WHEN ${ledgerTable.quantity_delta} = -1 THEN 'Used ' || ${item.name}
          ELSE 'Used ' || ${item.name} || ' x' || (-${ledgerTable.quantity_delta})
        END`,
        gte(ledgerTable.timestamp, ITEM_USE_COALESCE_WINDOW_SQL),
      ),
    )
    .run();

  return result.changes > 0;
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
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const wallet = loadWalletInTx(tx, characterId);
    const { system, purse } = wallet;
    const key = input.denomination.toLowerCase();
    const known = system.definitions.some(
      (definition) => definition.abbreviation.toLowerCase() === key,
    );
    if (!known || input.amount <= 0) {
      return;
    }
    const deltaBase = amountToBase(system, input.amount, input.denomination);
    // Exchangeable amounts must round to at least one base unit; a
    // non-exchangeable coin has no base value but can still move as whole coins.
    if (deltaBase <= 0 && system.byAbbreviation.has(key)) {
      return;
    }

    let nextPurse: CoinPurse;
    if (mode === "spend") {
      const result = deductFromPurse(
        system,
        purse,
        input.amount,
        input.denomination,
      );
      if (result.status === "insufficient") {
        throw new Error("Insufficient funds");
      }
      nextPurse = result.nextPurse;
    } else {
      nextPurse = creditPurse(system, purse, input.amount, input.denomination);
    }

    const valueDelta = writePurseInTx(tx, characterId, wallet, nextPurse);

    const note = trimmedNoteOrNull(input.note);
    const amount =
      deltaBase > 0
        ? formatBaseInDenomination(system, deltaBase, input.denomination)
        : formatCoinAmount(input.amount, input.denomination);
    insertLedgerEntryInTransaction(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: mode === "spend" ? "currency_spent" : "currency_received",
      // 0 means only non-exchangeable coins moved; store null so no label shows.
      value_delta: valueDelta === 0 ? null : valueDelta,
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
