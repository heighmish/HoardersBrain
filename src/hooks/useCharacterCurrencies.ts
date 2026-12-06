import type { CurrencyBalance, CurrencyDefinition } from "@/db/schema";
import { currencyBalancesTable, currencyDefinitionsTable } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import {
  buildCurrencySystem,
  CoinPurse,
  CurrencySystem,
  purseFromBalances,
} from "@/utils/currency";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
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
 * Two single-table queries watching their own table so balance writes keep
 * `system` (memoized on definitions alone) stable and do not re-trigger the
 * gear-value query. Rows from the previous character can linger for one render
 * after the id changes, and those are discarded wholesale rather than mixed
 * with fresh ones.
 */
export const useCharacterCurrencies = (
  characterId: number,
): CharacterCurrencies => {
  const definitionsQuery = useWatchedQuery<readonly CurrencyDefinition[]>({
    tables: ["currency_definitions"],
    queryFn: (db) =>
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
    initialData: EMPTY_DEFINITIONS,
    deps: [characterId],
  });
  const balancesQuery = useWatchedQuery<readonly CurrencyBalance[]>({
    tables: ["currency_balances"],
    queryFn: (db) =>
      db.query.currencyBalancesTable.findMany({
        where: eq(currencyBalancesTable.character_id, characterId),
      }),
    initialData: EMPTY_BALANCES,
    deps: [characterId],
  });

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
