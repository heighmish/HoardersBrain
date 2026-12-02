import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { itemsTable, storageLocationsTable } from "@/db/schema";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { addDatabaseChangeListener } from "expo-sqlite";
import { useEffect, useReducer, useRef } from "react";

export interface CharacterGearCopperResult {
  gearCopper: number;
  isReady: boolean;
  error: Error | undefined;
}

type GearCopperState = CharacterGearCopperResult;

type GearCopperAction =
  | { type: "RESET" }
  | { type: "LOADED"; gearCopper: number }
  | { type: "ERROR"; error: Error };

const createGearCopperState = (): GearCopperState => ({
  gearCopper: 0,
  isReady: false,
  error: undefined,
});

const gearCopperReducer = (
  state: GearCopperState,
  action: GearCopperAction,
): GearCopperState => {
  switch (action.type) {
    case "RESET":
      return createGearCopperState();
    case "LOADED":
      return { gearCopper: action.gearCopper, isReady: true, error: undefined };
    // A failed refresh keeps the last known total; isReady still flips so
    // consumers are not stuck in a permanent loading state.
    case "ERROR":
      return { ...state, isReady: true, error: action.error };
  }
};

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

const queryGearCopper = async (
  db: AppDatabase,
  characterId: number,
): Promise<number> => {
  const rows = await db
    .select({
      gearCopper: sql<number>`CAST(COALESCE(SUM(ROUND(
        ${itemsTable.value} * ${itemsTable.quantity} *
        CASE ${itemsTable.value_currency}
          WHEN 'pp' THEN 1000
          WHEN 'gp' THEN 100
          WHEN 'sp' THEN 10
          WHEN 'cp' THEN 1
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

  const total = rows[0]?.gearCopper;
  return typeof total === "number" ? total : Number(total ?? 0);
};

/**
 * Total carried gear value for a character, converted to copper pieces.
 *
 * Uses `addDatabaseChangeListener` instead of Drizzle's `useLiveQuery`
 * because `useLiveQuery` only subscribes to the query's primary `FROM` table
 * (here `items`), so a join against `storage_locations` would miss container
 * soft-delete/restore. Both tables are watched explicitly. Phase 6 data-driven
 * currency rates will also need to listen to rate changes.
 */
export const useCharacterGearCopper = (
  characterId: number,
): CharacterGearCopperResult => {
  const db = useDatabase();
  const [state, dispatch] = useReducer(
    gearCopperReducer,
    undefined,
    createGearCopperState,
  );
  // Monotonic sequence so a slower refresh can never overwrite a newer one
  // when writes land in quick succession or the character switches.
  const requestSequenceRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    dispatch({ type: "RESET" });

    const refresh = async (): Promise<void> => {
      const sequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = sequence;

      try {
        const gearCopper = await queryGearCopper(db, characterId);
        if (cancelled || sequence !== requestSequenceRef.current) {
          return;
        }
        dispatch({ type: "LOADED", gearCopper });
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
  }, [db, characterId]);

  return state;
};
