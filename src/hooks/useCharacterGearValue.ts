import { AppDatabase } from "@/db/DatabaseProvider";
import { itemsTable, storageLocationsTable } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import type { CurrencySystem } from "@/utils/currency";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";

export interface CharacterGearValueResult {
  gearBase: number;
  isReady: boolean;
  error: Error | undefined;
}

const queryGearBase = async (
  db: AppDatabase,
  characterId: number,
  system: CurrencySystem,
): Promise<number> => {
  if (system.byValueDesc.length === 0) {
    return 0;
  }

  const valueCases = sql.join(
    system.byValueDesc.map(
      (denomination) =>
        sql`WHEN ${denomination.abbreviation.toLowerCase()} THEN ${denomination.unitBase}`,
    ),
    sql` `,
  );

  const rows = await db
    .select({
      gearBase: sql<number>`CAST(COALESCE(SUM(ROUND(
        ${itemsTable.value} * ${itemsTable.quantity} *
        CASE lower(${itemsTable.value_currency})
          ${valueCases}
          ELSE 0
        END
      )), 0) AS INTEGER)`,
    })
    .from(itemsTable)
    .innerJoin(
      storageLocationsTable,
      eq(
        itemsTable.storage_location_id,
        storageLocationsTable.storage_location_id,
      ),
    )
    .where(
      and(
        eq(itemsTable.character_id, characterId),
        isNull(itemsTable.deleted_at),
        isNull(storageLocationsTable.deleted_at),
        isNotNull(itemsTable.value),
        isNotNull(itemsTable.value_currency),
        gt(itemsTable.value, 0),
        gt(itemsTable.quantity, 0),
      ),
    );

  const total = rows[0]?.gearBase;
  return typeof total === "number" ? total : Number(total ?? 0);
};

/**
 * Total carried gear value for a character, in currency base units.
 *
 * Watches `items` and `storage_locations` explicitly because the join spans
 * both tables, and re-runs when the currency system changes so definition edits
 * re-run the conversion. A failed refresh keeps the last known total while
 * still flipping `isReady` so consumers are never stuck loading.
 */
export const useCharacterGearValue = (
  characterId: number,
  currencies: { system: CurrencySystem; isReady: boolean },
): CharacterGearValueResult => {
  const { system, isReady: currenciesReady } = currencies;

  const query = useWatchedQuery<number>({
    tables: ["items", "storage_locations"],
    queryFn: (db) => queryGearBase(db, characterId, system),
    initialData: 0,
    deps: [characterId, system, currenciesReady],
    enabled: currenciesReady,
    resetOnDepsChange: true,
  });

  return {
    gearBase: query.data,
    isReady: query.updatedAt !== undefined || query.error !== undefined,
    error: query.error,
  };
};
