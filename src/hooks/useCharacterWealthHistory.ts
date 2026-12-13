import type { AppDatabase } from "@/db/DatabaseProvider";
import { itemsTable, ledgerTable } from "@/db/schema";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterGearValue } from "@/hooks/useCharacterGearValue";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import {
  baseToLedgerCopper,
  purseToBase,
  type CurrencySystem,
} from "@/utils/currency";
import type { NetWorthLedgerEntry } from "@/utils/wealthHistory";
import { and, desc, eq, isNotNull, ne, or } from "drizzle-orm";

interface LoadedWealthLedger {
  characterId: number;
  entries: NetWorthLedgerEntry[];
}

interface CharacterWealthHistoryResult {
  isReady: boolean;
  error: Error | undefined;
  system: CurrencySystem;
  entries: readonly NetWorthLedgerEntry[];
  currentNetWorthUnits: number;
}

const EMPTY_ENTRIES: readonly NetWorthLedgerEntry[] = [];
const EMPTY_LOADED: LoadedWealthLedger = {
  characterId: -1,
  entries: [],
};

const queryWealthLedger = (
  db: AppDatabase,
  characterId: number,
): Promise<NetWorthLedgerEntry[]> =>
  db
    .select({
      timestamp: ledgerTable.timestamp,
      value_delta: ledgerTable.value_delta,
      quantity_delta: ledgerTable.quantity_delta,
      item_value: itemsTable.value,
      item_value_currency: itemsTable.value_currency,
    })
    .from(ledgerTable)
    .leftJoin(itemsTable, eq(ledgerTable.item_id, itemsTable.item_id))
    .where(
      and(
        eq(ledgerTable.character_id, characterId),
        or(
          and(isNotNull(ledgerTable.value_delta), ne(ledgerTable.value_delta, 0)),
          and(
            isNotNull(ledgerTable.quantity_delta),
            ne(ledgerTable.quantity_delta, 0),
          ),
        ),
      ),
    )
    .orderBy(desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id));

export const useCharacterWealthHistory = (
  characterId: number,
): CharacterWealthHistoryResult => {
  const currencies = useCharacterCurrencies(characterId);
  const gearValue = useCharacterGearValue(characterId, currencies);

  const ledgerQuery = useWatchedQuery<LoadedWealthLedger>({
    tables: ["ledger", "items"],
    queryFn: (db) =>
      queryWealthLedger(db, characterId).then((entries) => ({
        characterId,
        entries,
      })),
    initialData: EMPTY_LOADED,
    deps: [characterId],
    resetOnDepsChange: true,
  });

  const ledgerFresh =
    ledgerQuery.updatedAt !== undefined &&
    ledgerQuery.data.characterId === characterId;

  const entries = ledgerFresh ? ledgerQuery.data.entries : EMPTY_ENTRIES;
  const currentPurseUnits = currencies.isReady
    ? baseToLedgerCopper(
        currencies.system,
        purseToBase(currencies.system, currencies.purse),
      )
    : 0;
  const currentGearUnits =
    currencies.isReady && gearValue.isReady
      ? baseToLedgerCopper(currencies.system, gearValue.gearBase)
      : 0;

  return {
    isReady: currencies.isReady && gearValue.isReady && ledgerFresh,
    error: currencies.error ?? gearValue.error ?? ledgerQuery.error,
    system: currencies.system,
    entries,
    currentNetWorthUnits: currentPurseUnits + currentGearUnits,
  };
};
