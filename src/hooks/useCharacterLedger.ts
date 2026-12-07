import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { ledgerTable } from "@/db/schema";
import { useTableChanges } from "@/hooks/useWatchedQuery";
import { toError } from "@/utils/errors";
import type { LedgerEntry, LedgerRestoreTarget } from "@/utils/ledger";
import { asc, desc, eq, getTableColumns, SQL, sql } from "drizzle-orm";
import { useEffect, useReducer, useRef } from "react";

const LEDGER_PAGE_SIZE = 50;

export type LedgerSortOrder = "desc" | "asc";

type LedgerState = {
  data: LedgerEntry[];
  hasMore: boolean;
  isReady: boolean;
  error: Error | undefined;
};

type LedgerAction =
  | { type: "LOADED"; entries: LedgerEntry[]; hasMore: boolean }
  | { type: "LOAD_ERROR"; error: Error };

const INITIAL_STATE: LedgerState = {
  data: [],
  hasMore: false,
  isReady: false,
  error: undefined,
};

// Exhaustive map so adding a column to `LedgerEntry` fails typecheck here
// instead of silently reusing stale row objects.
const ENTRY_FIELD_MAP: Record<keyof LedgerEntry, true> = {
  ledger_id: true,
  character_id: true,
  message: true,
  timestamp: true,
  kind: true,
  event_type: true,
  item_id: true,
  storage_location_id: true,
  quantity_delta: true,
  value_delta: true,
  note: true,
  activeItemId: true,
  restoreTarget: true,
};

const ENTRY_FIELDS = Object.keys(ENTRY_FIELD_MAP) as (keyof LedgerEntry)[];

/**
 * Reuses the previous object for rows whose fields are unchanged, so mounted
 * rows skip re-rendering even when new entries shift their index.
 */
const reuseUnchangedEntries = (
  previous: readonly LedgerEntry[],
  next: readonly LedgerEntry[],
) => {
  const byId = new Map(previous.map((entry) => [entry.ledger_id, entry]));
  let changed = previous.length !== next.length;
  const entries = next.map((entry, index) => {
    const existing = byId.get(entry.ledger_id);
    const reused =
      existing !== undefined &&
      ENTRY_FIELDS.every((field) => existing[field] === entry[field])
        ? existing
        : entry;
    if (previous[index] !== reused) {
      changed = true;
    }
    return reused;
  });
  return { entries, changed };
};

const ledgerReducer = (
  state: LedgerState,
  action: LedgerAction,
): LedgerState => {
  if (action.type === "LOAD_ERROR") {
    return { ...state, error: action.error };
  }

  const { entries, changed } = reuseUnchangedEntries(
    state.data,
    action.entries,
  );
  // A write to an unrelated item or container leaves the window untouched;
  // keeping the same state skips the whole list render.
  if (
    !changed &&
    state.isReady &&
    state.hasMore === action.hasMore &&
    state.error === undefined
  ) {
    return state;
  }
  return {
    data: entries,
    hasMore: action.hasMore,
    isReady: true,
    error: undefined,
  };
};

// instr avoids LIKE wildcard escaping when the needle contains % or _.
const buildBaseFilter = (characterId: number, needle: string): SQL => {
  if (needle.length === 0) {
    return eq(ledgerTable.character_id, characterId);
  }

  return sql`${ledgerTable.character_id} = ${characterId} AND (
    instr(lower(${ledgerTable.message}), ${needle}) > 0
    OR instr(lower(coalesce(${ledgerTable.note}, '')), ${needle}) > 0
    OR instr(lower(${ledgerTable.kind}), ${needle}) > 0
  )`;
};

// `ORDER BY timestamp, ledger_id` keeps the composite idx_ledger_char_time
// index usable for the windowed fetch.
const queryLedgerWindow = async (
  db: AppDatabase,
  characterId: number,
  where: SQL,
  sortOrder: LedgerSortOrder,
  limit: number,
): Promise<LedgerEntry[]> => {
  const rows = await db
    .select({
      ...getTableColumns(ledgerTable),
      // Explicit table qualifiers are required: Drizzle strips table prefixes
      // from column interpolations in single-table `select`s.
      is_active: sql<number>`CASE WHEN "ledger"."item_id" IS NOT NULL AND EXISTS (
        SELECT 1 FROM items i
        WHERE i.item_id = "ledger"."item_id"
          AND i.character_id = ${characterId} AND i.deleted_at IS NULL
      ) THEN 1 ELSE 0 END`,
      // Only the newest entry for a still-deleted row offers Restore, so a
      // delete/restore history never shows duplicate buttons.
      restore_target: sql<LedgerRestoreTarget | null>`CASE
        WHEN "ledger"."item_id" IS NOT NULL
          AND COALESCE("ledger"."event_type", '') != 'item_restored'
          AND EXISTS (SELECT 1 FROM items i
            WHERE i.item_id = "ledger"."item_id"
              AND i.character_id = ${characterId} AND i.deleted_at IS NOT NULL)
          AND "ledger"."ledger_id" = (SELECT MAX(l2.ledger_id) FROM ledger l2
            WHERE l2.character_id = ${characterId}
              AND l2.item_id = "ledger"."item_id")
          THEN 'item'
        WHEN "ledger"."kind" = 'container'
          AND "ledger"."storage_location_id" IS NOT NULL
          AND COALESCE("ledger"."event_type", '') != 'container_restored'
          AND EXISTS (SELECT 1 FROM storage_locations s
            WHERE s.storage_location_id = "ledger"."storage_location_id"
              AND s.character_id = ${characterId} AND s.deleted_at IS NOT NULL)
          AND "ledger"."ledger_id" = (SELECT MAX(l2.ledger_id) FROM ledger l2
            WHERE l2.character_id = ${characterId} AND l2.kind = 'container'
              AND l2.storage_location_id = "ledger"."storage_location_id")
          THEN 'container'
        ELSE NULL
      END`,
    })
    .from(ledgerTable)
    .where(where)
    .orderBy(
      ...(sortOrder === "asc"
        ? [asc(ledgerTable.timestamp), asc(ledgerTable.ledger_id)]
        : [desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id)]),
    )
    .limit(limit);

  return rows.map(({ is_active, restore_target, ...row }) => ({
    ...row,
    activeItemId:
      row.item_id !== null && Number(is_active) === 1 ? row.item_id : null,
    restoreTarget: restore_target,
  }));
};

/**
 * Window-based live query for the ledger page. The window holds every row the
 * user has paged in; writes and filter/sort changes refetch that window, so
 * mutated rows are always reflected and pagination is never dropped.
 *
 * Row-level Restore/active state is computed by the window query, so a page
 * load is one SQL pass and one dispatch. Unchanged rows keep their reference,
 * so mounted rows and unrelated item/container edits never re-render.
 *
 * State only resets on a character switch, which remounts the screen, so the
 * list never flashes back to a spinner while typing a search or toggling sort.
 */
export const useCharacterLedger = (
  characterId: number,
  options?: {
    query?: string;
    sortOrder?: LedgerSortOrder;
  },
): {
  data: LedgerEntry[];
  hasMore: boolean;
  isReady: boolean;
  error: Error | undefined;
  loadMore: () => void;
} => {
  const db = useDatabase();
  const needle = (options?.query ?? "").trim().toLowerCase();
  const sortOrder = options?.sortOrder ?? "desc";

  const [state, dispatch] = useReducer(ledgerReducer, INITIAL_STATE);
  // Monotonic sequence so a slower fetch can never overwrite a newer one when
  // writes, pagination and filter changes overlap.
  const requestSeqRef = useRef(0);
  const limitRef = useRef(LEDGER_PAGE_SIZE);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const fetchWindowRef = useRef<
    ((limit: number, onError?: () => void) => void) | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    const baseFilter = buildBaseFilter(characterId, needle);

    limitRef.current = LEDGER_PAGE_SIZE;
    hasMoreRef.current = false;
    loadingMoreRef.current = false;

    const fetchWindow = (limit: number, onError?: () => void): void => {
      const seq = ++requestSeqRef.current;

      void queryLedgerWindow(
        db,
        characterId,
        baseFilter,
        sortOrder,
        limit + 1,
      ).then(
        (result) => {
          if (cancelled || seq !== requestSeqRef.current) {
            return;
          }
          hasMoreRef.current = result.length > limit;
          loadingMoreRef.current = false;
          dispatch({
            type: "LOADED",
            entries: result.slice(0, limit),
            hasMore: hasMoreRef.current,
          });
        },
        (error: unknown) => {
          if (cancelled || seq !== requestSeqRef.current) {
            return;
          }
          loadingMoreRef.current = false;
          onError?.();
          dispatch({ type: "LOAD_ERROR", error: toError(error) });
        },
      );
    };

    fetchWindowRef.current = fetchWindow;
    fetchWindow(LEDGER_PAGE_SIZE);

    return () => {
      cancelled = true;
      // Invalidate any in-flight fetch so it cannot dispatch after cleanup.
      requestSeqRef.current += 1;
      if (fetchWindowRef.current === fetchWindow) {
        fetchWindowRef.current = null;
      }
    };
  }, [db, characterId, needle, sortOrder]);

  // Writes refetch the current window. `loadMore` has already expanded
  // `limitRef`, so an overlapping change keeps pagination.
  useTableChanges(["ledger", "items", "storage_locations"], () => {
    fetchWindowRef.current?.(limitRef.current);
  });

  const loadMore = (): void => {
    // `hasMoreRef` only flips true after the initial window loads, so this
    // also blocks pagination before the first page arrives.
    if (!hasMoreRef.current || loadingMoreRef.current) {
      return;
    }

    loadingMoreRef.current = true;
    limitRef.current += LEDGER_PAGE_SIZE;
    fetchWindowRef.current?.(limitRef.current, () => {
      // Roll back so a retry refetches the same page.
      limitRef.current = Math.max(
        LEDGER_PAGE_SIZE,
        limitRef.current - LEDGER_PAGE_SIZE,
      );
    });
  };

  return { ...state, loadMore };
};
