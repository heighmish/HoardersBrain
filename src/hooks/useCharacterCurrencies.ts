import { useDatabase } from "@/db/DatabaseProvider";
import type { CurrencyBalance, CurrencyDefinition } from "@/db/schema";
import { currencyBalancesTable, currencyDefinitionsTable } from "@/db/schema";
import {
  buildCurrencySystem,
  CoinPurse,
  CurrencySystem,
  purseFromBalances,
} from "@/utils/currency";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { useMemo } from "react";

export interface CharacterCurrencies {
  definitions: readonly CurrencyDefinition[];
  system: CurrencySystem;
  purse: CoinPurse;
  isReady: boolean;
  error: Error | undefined;
}

const EMPTY_DEFINITIONS: readonly CurrencyDefinition[] = [];
const EMPTY_BALANCES: readonly CurrencyBalance[] = [];

/**
 * Active definitions and balances as one live wallet.
 *
 * Two single-table queries: `useLiveQuery` only subscribes to a relational
 * query's primary table, so a definition/balance join would miss one side.
 * Rows from the previous character can linger for one render after the id
 * changes, and those are discarded wholesale rather than mixed with fresh ones.
 */
export const useCharacterCurrencies = (
  characterId: number,
): CharacterCurrencies => {
  const db = useDatabase();
  const definitionsQuery = useLiveQuery(
    db.query.currencyDefinitionsTable.findMany({
      where: and(
        eq(currencyDefinitionsTable.character_id, characterId),
        isNull(currencyDefinitionsTable.deleted_at),
      ),
      orderBy: [
        desc(currencyDefinitionsTable.unit_value),
        asc(currencyDefinitionsTable.currency_id),
      ],
    }),
    [characterId],
  );
  const balancesQuery = useLiveQuery(
    db.query.currencyBalancesTable.findMany({
      where: eq(currencyBalancesTable.character_id, characterId),
    }),
    [characterId],
  );

  const {
    data: definitionsData,
    updatedAt: definitionsUpdatedAt,
    error: definitionsError,
  } = definitionsQuery;
  const {
    data: balancesData,
    updatedAt: balancesUpdatedAt,
    error: balancesError,
  } = balancesQuery;

  const fresh =
    definitionsUpdatedAt !== undefined &&
    balancesUpdatedAt !== undefined &&
    definitionsData.every((row) => row.character_id === characterId) &&
    balancesData.every((row) => row.character_id === characterId);
  const definitions = fresh ? definitionsData : EMPTY_DEFINITIONS;
  const balances = fresh ? balancesData : EMPTY_BALANCES;

  // Memoized on definitions alone so balance writes keep the same system
  // identity (consumers such as the gear-value query key effects on it).
  const system = useMemo(() => buildCurrencySystem(definitions), [definitions]);
  const purse = useMemo(
    () => purseFromBalances(definitions, balances),
    [definitions, balances],
  );

  return {
    definitions,
    system,
    purse,
    isReady: fresh,
    error: definitionsError ?? balancesError,
  };
};
