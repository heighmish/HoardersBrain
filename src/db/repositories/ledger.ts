import type { Item } from "@/db/schema";
import { LedgerEventType, LedgerKind, ledgerTable } from "@/db/schema";
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { trimmedOrNull } from "@/utils/text";
import type { RepositoryTransaction } from "./txHelpers";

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

export const insertLedgerEntryInTx = (
  tx: RepositoryTransaction,
  entry: LedgerEntryInput,
): void => {
  tx.insert(ledgerTable).values(entry).run();
};

export type ItemLedgerEntry = {
  event_type: LedgerEventType;
  quantity_delta?: number | null;
  value_delta?: number | null;
  note?: string | null;
  message: string;
  character_id?: number;
  storage_location_id?: number | null;
};

/** Ledger row for an item event, defaulting character and container to the item's. */
export const insertItemLedgerInTx = (
  tx: RepositoryTransaction,
  item: Item,
  entry: ItemLedgerEntry,
): void => {
  insertLedgerEntryInTx(tx, {
    character_id: entry.character_id ?? item.character_id,
    kind: "item",
    event_type: entry.event_type,
    item_id: item.item_id,
    storage_location_id: entry.storage_location_id ?? item.storage_location_id,
    quantity_delta: entry.quantity_delta,
    value_delta: entry.value_delta,
    note: entry.note,
    message: entry.message,
  });
};

/** `Name x2` for stacks; a bare name for singles. */
export const formatItemQty = (name: string, quantity: number): string =>
  quantity > 1 ? `${name} x${quantity}` : name;

/** A zero purse change means only non-exchangeable coins moved; store null. */
export const ledgerValueDelta = (delta: number | null): number | null =>
  delta === 0 ? null : delta;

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

export const formatNoteSuffix = (note?: string | null): string => {
  const trimmed = trimmedOrNull(note);
  return trimmed === null ? "" : ` — ${trimmed}`;
};
