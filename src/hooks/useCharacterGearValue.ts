import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { itemsTable, storageLocationsTable } from "@/db/schema";
import type { CurrencySystem } from "@/utils/currency";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { addDatabaseChangeListener } from "expo-sqlite";
import { useEffect, useReducer, useRef } from "react";

export interface CharacterGearValueResult {
  gearBase: number;
  isReady: boolean;
  error: Error | undefined;
}

type GearValueState = CharacterGearValueResult;

type GearValueAction =
  | { type: "RESET" }
  | { type: "LOADED"; gearBase: number }
  | { type: "ERROR"; error: Error };

const createGearValueState = (): GearValueState => ({
  gearBase: 0,
  isReady: false,
  error: undefined,
});

const gearValueReducer = (
  state: GearValueState,
  action: GearValueAction,
): GearValueState => {
  switch (action.type) {
    case "RESET":
      return createGearValueState();
    case "LOADED":
      return { gearBase: action.gearBase, isReady: true, error: undefined };
    // A failed refresh keeps the last known total; isReady still flips so
    // consumers are not stuck in a permanent loading state.
    case "ERROR":
      return { ...state, isReady: true, error: action.error };
  }
};

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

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
 * Uses `addDatabaseChangeListener` instead of Drizzle's `useLiveQuery`
 * because `useLiveQuery` only subscribes to the query's primary `FROM` table
 * (here `items`), so a join against `storage_locations` would miss container
 * soft-delete/restore. Both tables are watched explicitly, and the currency
 * system is an effect dependency so definition changes re-run the conversion.
 */
export const useCharacterGearValue = (
  characterId: number,
  currencies: { system: CurrencySystem; isReady: boolean },
): CharacterGearValueResult => {
  const db = useDatabase();
  const { system, isReady: currenciesReady } = currencies;
  const [state, dispatch] = useReducer(
    gearValueReducer,
    undefined,
    createGearValueState,
  );
  // Monotonic sequence so a slower refresh can never overwrite a newer one
  // when writes land in quick succession or the character switches.
  const requestSequenceRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    dispatch({ type: "RESET" });

    if (!currenciesReady) {
      return () => {
        cancelled = true;
        requestSequenceRef.current += 1;
      };
    }

    const refresh = async (): Promise<void> => {
      const sequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = sequence;

      try {
        const gearBase = await queryGearBase(db, characterId, system);
        if (cancelled || sequence !== requestSequenceRef.current) {
          return;
        }
        dispatch({ type: "LOADED", gearBase });
      } catch (error: unknown) {
        if (cancelled || sequence !== requestSequenceRef.current) {
          return;
        }
        dispatch({ type: "ERROR", error: toError(error) });
      }
    };

    const subscription = addDatabaseChangeListener(({ tableName }) => {
      if (tableName !== "items" && tableName !== "storage_locations") {
        return;
      }
      void refresh();
    });

    void refresh();

    return () => {
      cancelled = true;
      // Invalidate any in-flight refresh so it cannot dispatch after unmount.
      requestSequenceRef.current += 1;
      subscription.remove();
    };
  }, [db, characterId, system, currenciesReady]);

  return state;
};
