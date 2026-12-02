import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { Ledger, itemsTable, storageLocationsTable } from "@/db/schema";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { addDatabaseChangeListener } from "expo-sqlite";
import { useEffect, useReducer, useRef } from "react";

// Stay well under SQLite's default bind-parameter limit (999 before 3.32).
const CHUNK_SIZE = 500;

export interface LedgerRowStates {
  activeItemIds: ReadonlySet<number>;
  latestDeletedItemLedgerId: ReadonlyMap<number, number>;
  latestDeletedContainerLedgerId: ReadonlyMap<number, number>;
  isReady: boolean;
  error: Error | undefined;
}

type LedgerRowStatesData = Pick<
  LedgerRowStates,
  | "activeItemIds"
  | "latestDeletedItemLedgerId"
  | "latestDeletedContainerLedgerId"
>;

type LedgerRowStatesState = LedgerRowStates & {
  characterId: number;
};

type LedgerRowStatesAction =
  | { type: "LOADED"; characterId: number; data: LedgerRowStatesData }
  | { type: "ERROR"; characterId: number; error: Error };

const EMPTY_ROW_STATES: LedgerRowStatesData = {
  activeItemIds: new Set(),
  latestDeletedItemLedgerId: new Map(),
  latestDeletedContainerLedgerId: new Map(),
};

const createInitialState = (characterId: number): LedgerRowStatesState => ({
  characterId,
  ...EMPTY_ROW_STATES,
  isReady: false,
  error: undefined,
});

const ledgerRowStatesReducer = (
  state: LedgerRowStatesState,
  action: LedgerRowStatesAction,
): LedgerRowStatesState => {
  switch (action.type) {
    case "LOADED":
      return {
        characterId: action.characterId,
        ...action.data,
        isReady: true,
        error: undefined,
      };
    // A failed refresh keeps the last known row states for the same character;
    // isReady still flips so consumers are not stuck in a loading state.
    case "ERROR": {
      const base =
        state.characterId === action.characterId
          ? state
          : createInitialState(action.characterId);
      return { ...base, isReady: true, error: action.error };
    }
  }
};

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

const toSortedUniqueKey = (ids: readonly number[]): string =>
  [...new Set(ids)].sort((a, b) => a - b).join(",");

const fromSortedUniqueKey = (key: string): number[] =>
  key.length === 0 ? [] : key.split(",").map(Number);

const queryLedgerRowStates = async (
  db: AppDatabase,
  characterId: number,
  itemIds: readonly number[],
  containerIds: readonly number[],
): Promise<LedgerRowStatesData> => {
  const activeItemIds = new Set<number>();
  const latestDeletedItemLedgerId = new Map<number, number>();
  const latestDeletedContainerLedgerId = new Map<number, number>();

  for (let start = 0; start < itemIds.length; start += CHUNK_SIZE) {
    const chunk = itemIds.slice(start, start + CHUNK_SIZE);
    const rows = await db
      .select({
        item_id: itemsTable.item_id,
        is_active: sql<number>`CASE WHEN "items"."deleted_at" IS NULL THEN 1 ELSE 0 END`,
        // Explicit table qualifiers are required: Drizzle strips table prefixes
        // from column interpolations in single-table `select`s, which would turn
        // `ledger.item_id = items.item_id` into `"item_id" = "item_id"`.
        latest_ledger_id: sql<number | null>`CASE
          WHEN "items"."deleted_at" IS NOT NULL THEN (
            SELECT MAX(l.ledger_id)
            FROM ledger l
            WHERE l.character_id = ${characterId}
              AND l.item_id = "items"."item_id"
          )
          ELSE NULL
        END`,
      })
      .from(itemsTable)
      .where(
        and(
          eq(itemsTable.character_id, characterId),
          inArray(itemsTable.item_id, chunk),
        ),
      );

    for (const row of rows) {
      if (Number(row.is_active) === 1) {
        activeItemIds.add(row.item_id);
      } else if (row.latest_ledger_id !== null) {
        latestDeletedItemLedgerId.set(
          row.item_id,
          Number(row.latest_ledger_id),
        );
      }
    }
  }

  for (let start = 0; start < containerIds.length; start += CHUNK_SIZE) {
    const chunk = containerIds.slice(start, start + CHUNK_SIZE);
    const rows = await db
      .select({
        storage_location_id: storageLocationsTable.storage_location_id,
        latest_ledger_id: sql<number | null>`(
          SELECT MAX(l.ledger_id)
          FROM ledger l
          WHERE l.character_id = ${characterId}
            AND l.kind = 'container'
            AND l.storage_location_id = "storage_locations"."storage_location_id"
        )`,
      })
      .from(storageLocationsTable)
      .where(
        and(
          eq(storageLocationsTable.character_id, characterId),
          isNotNull(storageLocationsTable.deleted_at),
          inArray(storageLocationsTable.storage_location_id, chunk),
        ),
      );

    for (const row of rows) {
      if (row.latest_ledger_id !== null) {
        latestDeletedContainerLedgerId.set(
          row.storage_location_id,
          Number(row.latest_ledger_id),
        );
      }
    }
  }

  return {
    activeItemIds,
    latestDeletedItemLedgerId,
    latestDeletedContainerLedgerId,
  };
};

/**
 * Row-level state for the ledger page: which items are still active and, for
 * rows referenced by the current page, the newest ledger entry that carries
 * their Restore action.
 *
 * Uses `addDatabaseChangeListener` instead of Drizzle's `useLiveQuery` because
 * the refresh spans `items`, `storage_locations` and `ledger` (correlated
 * subqueries), and `useLiveQuery` only subscribes to the primary `FROM` table.
 * State only resets on a character switch: pagination growth and database
 * changes refresh in place so the list never flashes back to a spinner.
 */
export const useLedgerRowStates = (
  characterId: number,
  entries: readonly Ledger[],
): LedgerRowStates => {
  const db = useDatabase();
  const [state, dispatch] = useReducer(
    ledgerRowStatesReducer,
    characterId,
    createInitialState,
  );
  // Monotonic sequence so a slower refresh can never overwrite a newer one
  // when writes land in quick succession or the character switches.
  const requestSequenceRef = useRef(0);

  const itemIds: number[] = [];
  const containerIds: number[] = [];
  for (const entry of entries) {
    if (entry.item_id !== null) {
      itemIds.push(entry.item_id);
    }
    if (entry.kind === "container" && entry.storage_location_id !== null) {
      containerIds.push(entry.storage_location_id);
    }
  }
  const itemIdsKey = toSortedUniqueKey(itemIds);
  const containerIdsKey = toSortedUniqueKey(containerIds);

  useEffect(() => {
    let cancelled = false;
    // Ids are rebuilt from the dependency keys so the effect never depends
    // on the freshly allocated arrays built during render.
    const entryItemIds = fromSortedUniqueKey(itemIdsKey);
    const entryContainerIds = fromSortedUniqueKey(containerIdsKey);

    const refresh = (): void => {
      const sequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = sequence;

      if (entryItemIds.length === 0 && entryContainerIds.length === 0) {
        dispatch({ type: "LOADED", characterId, data: EMPTY_ROW_STATES });
        return;
      }

      void queryLedgerRowStates(
        db,
        characterId,
        entryItemIds,
        entryContainerIds,
      ).then(
        (data) => {
          if (cancelled || sequence !== requestSequenceRef.current) {
            return;
          }
          dispatch({ type: "LOADED", characterId, data });
        },
        (error: unknown) => {
          if (cancelled || sequence !== requestSequenceRef.current) {
            return;
          }
          dispatch({ type: "ERROR", characterId, error: toError(error) });
        },
      );
    };

    const subscription = addDatabaseChangeListener(({ tableName }) => {
      if (
        tableName !== "items" &&
        tableName !== "storage_locations" &&
        tableName !== "ledger"
      ) {
        return;
      }
      refresh();
    });

    refresh();

    return () => {
      cancelled = true;
      // Invalidate any in-flight refresh so it cannot dispatch after unmount.
      requestSequenceRef.current += 1;
      subscription.remove();
    };
  }, [db, characterId, itemIdsKey, containerIdsKey]);

  if (state.characterId !== characterId) {
    return createInitialState(characterId);
  }

  return state;
};
