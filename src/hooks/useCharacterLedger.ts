import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { Ledger, ledgerTable } from "@/db/schema";
import { useTableChanges } from "@/hooks/useWatchedQuery";
import { and, asc, desc, eq, or, SQL, sql } from "drizzle-orm";
import { useCallback, useEffect, useReducer, useRef } from "react";

const LEDGER_PAGE_SIZE = 20;

export type LedgerSortOrder = "desc" | "asc";

type LedgerState = {
  data: Ledger[];
  hasMore: boolean;
  isReady: boolean;
  isLoadingMore: boolean;
  error: Error | undefined;
};

type LedgerAction =
  | { type: "LOAD_MORE_START" }
  | { type: "LOADED"; rows: Ledger[]; hasMore: boolean }
  | { type: "LOAD_ERROR"; error: Error };

const createLedgerState = (): LedgerState => ({
  data: [],
  hasMore: false,
  isReady: false,
  isLoadingMore: false,
  error: undefined,
});

const ledgerReducer = (
  state: LedgerState,
  action: LedgerAction,
): LedgerState => {
  switch (action.type) {
    case "LOAD_MORE_START":
      return { ...state, isLoadingMore: true, error: undefined };
    case "LOADED":
      return {
        data: action.rows,
        hasMore: action.hasMore,
        isReady: true,
        isLoadingMore: false,
        error: undefined,
      };
    case "LOAD_ERROR":
      return { ...state, isLoadingMore: false, error: action.error };
  }
};

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error));

const requireSql = (condition: SQL | undefined): SQL => {
  if (condition === undefined) {
    throw new Error("Expected a non-empty SQL condition");
  }
  return condition;
};

// instr avoids LIKE wildcard escaping when the needle contains % or _.
const buildBaseFilter = (characterId: number, needle: string): SQL => {
  const characterFilter = eq(ledgerTable.character_id, characterId);
  if (needle.length === 0) {
    return characterFilter;
  }

  return requireSql(
    and(
      characterFilter,
      or(
        sql`instr(lower(${ledgerTable.message}), ${needle}) > 0`,
        sql`instr(lower(coalesce(${ledgerTable.note}, '')), ${needle}) > 0`,
        sql`instr(lower(${ledgerTable.kind}), ${needle}) > 0`,
      ),
    ),
  );
};

// `ORDER BY timestamp, ledger_id` keeps the composite idx_ledger_char_time
// index usable for the windowed fetch.
const queryLedgerRows = async (
  db: AppDatabase,
  where: SQL,
  sortOrder: LedgerSortOrder,
  limit: number,
): Promise<Ledger[]> =>
  db.query.ledgerTable.findMany({
    where,
    orderBy:
      sortOrder === "asc"
        ? [asc(ledgerTable.timestamp), asc(ledgerTable.ledger_id)]
        : [desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id)],
    limit,
  });

/**
 * Window-based live query for the ledger page. A write (including in-place
 * coalescing of quick-use rows) refetches the current window instead of
 * patching rows by cursor, so mutated rows are always reflected.
 *
 * Filter and sort changes replace the window in place: state only resets on a
 * character switch, which remounts the screen, so the list never flashes back
 * to a spinner while typing a search or toggling sort order.
 */
export const useCharacterLedger = (
  characterId: number,
  options?: {
    query?: string;
    sortOrder?: LedgerSortOrder;
  },
): {
  data: Ledger[];
  hasMore: boolean;
  isReady: boolean;
  isLoadingMore: boolean;
  error: Error | undefined;
  loadMore: () => void;
} => {
  const db = useDatabase();
  const needle = (options?.query ?? "").trim().toLowerCase();
  const sortOrder = options?.sortOrder ?? "desc";

  const [state, dispatch] = useReducer(
    ledgerReducer,
    undefined,
    createLedgerState,
  );
  // Monotonic sequence so a slower window fetch can never overwrite a newer
  // one when writes, pagination and filter changes overlap.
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
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      void queryLedgerRows(db, baseFilter, sortOrder, limit + 1).then(
        (result) => {
          if (cancelled || seq !== requestSeqRef.current) {
            return;
          }
          hasMoreRef.current = result.length > limit;
          loadingMoreRef.current = false;
          dispatch({
            type: "LOADED",
            rows: result.slice(0, limit),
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

  // A write (including in-place coalescing of quick-use rows) refetches the
  // current window so mutated rows are always reflected.
  useTableChanges(["ledger"], () => {
    fetchWindowRef.current?.(limitRef.current);
  });

  const loadMore = useCallback(() => {
    // `hasMoreRef` only flips true after the initial window loads, so this
    // also blocks pagination before the first page arrives.
    if (!hasMoreRef.current || loadingMoreRef.current) {
      return;
    }
    const fetchWindow = fetchWindowRef.current;
    if (fetchWindow === null) {
      return;
    }

    const nextLimit = limitRef.current + LEDGER_PAGE_SIZE;
    limitRef.current = nextLimit;
    loadingMoreRef.current = true;
    dispatch({ type: "LOAD_MORE_START" });

    fetchWindow(nextLimit, () => {
      // Roll back the window so a retry refetches the same page. The effect's
      // cancellation/sequence guards keep this from touching a newer window.
      limitRef.current = Math.max(
        LEDGER_PAGE_SIZE,
        limitRef.current - LEDGER_PAGE_SIZE,
      );
    });
  }, []);

  return { ...state, loadMore };
};
