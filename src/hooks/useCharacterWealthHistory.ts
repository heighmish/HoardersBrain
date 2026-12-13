import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Tag } from "@/db/schema";
import { ledgerTable } from "@/db/schema";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterGearValue } from "@/hooks/useCharacterGearValue";
import { useCharacterItemTags } from "@/hooks/useCharacterItemTags";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import {
  baseToLedgerCopper,
  purseToBase,
  type CurrencySystem,
} from "@/utils/currency";
import type { WealthLedgerEntry } from "@/utils/wealthHistory";
import { and, desc, eq, isNotNull, ne } from "drizzle-orm";

interface LoadedWealthLedger {
  characterId: number;
  entries: WealthLedgerEntry[];
}

interface CharacterWealthHistoryResult {
  isReady: boolean;
  error: Error | undefined;
  system: CurrencySystem;
  entries: readonly WealthLedgerEntry[];
  currentPurseUnits: number;
  currentGearUnits: number;
  tagsByItemId: ReadonlyMap<number, readonly Tag[]>;
}

const EMPTY_ENTRIES: readonly WealthLedgerEntry[] = [];
const EMPTY_LOADED: LoadedWealthLedger = {
  characterId: -1,
  entries: [],
};

const queryWealthLedger = (
  db: AppDatabase,
  characterId: number,
): Promise<WealthLedgerEntry[]> =>
  db
    .select({
      timestamp: ledgerTable.timestamp,
      kind: ledgerTable.kind,
      event_type: ledgerTable.event_type,
      item_id: ledgerTable.item_id,
      value_delta: ledgerTable.value_delta,
    })
    .from(ledgerTable)
    .where(
      and(
        eq(ledgerTable.character_id, characterId),
        isNotNull(ledgerTable.value_delta),
        ne(ledgerTable.value_delta, 0),
      ),
    )
    .orderBy(desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id));

export const useCharacterWealthHistory = (
  characterId: number,
): CharacterWealthHistoryResult => {
  const currencies = useCharacterCurrencies(characterId);
  const gearValue = useCharacterGearValue(characterId, currencies);
  const characterTags = useCharacterTags(characterId);
  const tagsByItemId = useCharacterItemTags(characterId, characterTags);

  const ledgerQuery = useWatchedQuery<LoadedWealthLedger>({
    tables: ["ledger"],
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
    currentPurseUnits,
    currentGearUnits,
    tagsByItemId,
  };
};
