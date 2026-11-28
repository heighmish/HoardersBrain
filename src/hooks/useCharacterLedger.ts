import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { Ledger, ledgerTable } from "@/db/schema";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  or,
  SQL,
  sql,
} from "drizzle-orm";
import { addDatabaseChangeListener } from "expo-sqlite";
import { useCallback, useEffect, useReducer, useRef } from "react";

export const LEDGER_PAGE_SIZE = 20;

export type LedgerSortOrder = "desc" | "asc";

type LedgerCursor = {
  timestamp: string | null;
  ledgerId: number;
};

type LedgerState = {
  data: Ledger[];
  hasMore: boolean;
  isReady: boolean;
  isLoadingMore: boolean;
  error: Error | undefined;
};

type LedgerAction =
  | { type: "LOAD_INITIAL_SUCCESS"; rows: Ledger[]; hasMore: boolean }
  | { type: "LOAD_INITIAL_ERROR"; error: Error }
  | { type: "LOAD_MORE_START" }
  | { type: "APPEND_ROWS"; rows: Ledger[]; hasMore: boolean }
  | { type: "PREPEND_ROWS"; rows: Ledger[] }
  | { type: "LOAD_MORE_ERROR"; error: Error }
  | { type: "SYNC_ERROR"; error: Error };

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
    case "LOAD_INITIAL_SUCCESS":
      return {
        data: action.rows,
        hasMore: action.hasMore,
        isReady: true,
        isLoadingMore: false,
        error: undefined,
      };
    case "LOAD_INITIAL_ERROR":
      return { ...state, isLoadingMore: false, error: action.error };
    case "LOAD_MORE_START":
      return { ...state, isLoadingMore: true, error: undefined };
    case "APPEND_ROWS":
      return {
        ...state,
        data: [...state.data, ...action.rows],
        hasMore: action.hasMore,
        isLoadingMore: false,
        error: undefined,
      };
    case "PREPEND_ROWS":
      return {
        ...state,
        data: [...action.rows, ...state.data],
        error: undefined,
      };
    case "LOAD_MORE_ERROR":
      return { ...state, isLoadingMore: false, error: action.error };
    case "SYNC_ERROR":
      return { ...state, error: action.error };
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

// Raw timestamp comparisons (no coalesce wrapper) keep the composite
// idx_ledger_char_time index usable for cursor seeks.
const buildCursorCondition = (
  cursor: LedgerCursor,
  direction: "before" | "after",
): SQL => {
  if (cursor.timestamp !== null) {
    return direction === "before"
      ? requireSql(
          or(
            lt(ledgerTable.timestamp, cursor.timestamp),
            and(
              eq(ledgerTable.timestamp, cursor.timestamp),
              lt(ledgerTable.ledger_id, cursor.ledgerId),
            ),
            isNull(ledgerTable.timestamp),
          ),
        )
      : requireSql(
          or(
            gt(ledgerTable.timestamp, cursor.timestamp),
            and(
              eq(ledgerTable.timestamp, cursor.timestamp),
              gt(ledgerTable.ledger_id, cursor.ledgerId),
            ),
          ),
        );
  }

  return direction === "before"
    ? requireSql(
        and(
          isNull(ledgerTable.timestamp),
          lt(ledgerTable.ledger_id, cursor.ledgerId),
        ),
      )
    : requireSql(
        or(
          isNotNull(ledgerTable.timestamp),
          and(
            isNull(ledgerTable.timestamp),
            gt(ledgerTable.ledger_id, cursor.ledgerId),
          ),
        ),
      );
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

const queryLedgerRows = async (
  db: AppDatabase,
  where: SQL,
  sortOrder: LedgerSortOrder,
  limit?: number,
): Promise<Ledger[]> => {
  const rows = await db.query.ledgerTable.findMany({
    where,
    orderBy:
      sortOrder === "asc"
        ? [asc(ledgerTable.timestamp), asc(ledgerTable.ledger_id)]
        : [desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id)],
    limit,
  });
  return rows;
};

const excludeKnownRows = (existing: Ledger[], incoming: Ledger[]): Ledger[] => {
  const knownIds = new Set(existing.map((row) => row.ledger_id));
  return incoming.filter((row) => !knownIds.has(row.ledger_id));
};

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
  const generationRef = useRef(0);
  const initialLoadedRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const rowsRef = useRef<Ledger[]>([]);
  const hasMoreRef = useRef(false);

  useEffect(() => {
    generationRef.current += 1;
    const generation = generationRef.current;
    initialLoadedRef.current = false;
    loadingMoreRef.current = false;
    rowsRef.current = [];
    hasMoreRef.current = false;

    const baseFilter = buildBaseFilter(characterId, needle);

    const loadInitialPage = async (): Promise<void> => {
      const result = await queryLedgerRows(
        db,
        baseFilter,
        sortOrder,
        LEDGER_PAGE_SIZE + 1,
      );
      if (generation !== generationRef.current) {
        return;
      }

      const rows = result.slice(0, LEDGER_PAGE_SIZE);
      const hasMore = result.length > LEDGER_PAGE_SIZE;
      rowsRef.current = rows;
      hasMoreRef.current = hasMore;
      initialLoadedRef.current = true;
      dispatch({ type: "LOAD_INITIAL_SUCCESS", rows, hasMore });
    };

    const syncIncremental = async (): Promise<void> => {
      const current = rowsRef.current;
      if (!initialLoadedRef.current || current.length === 0) {
        await loadInitialPage();
        return;
      }

      if (sortOrder === "desc") {
        const head = current[0];
        if (head === undefined) {
          return;
        }
        const result = await queryLedgerRows(
          db,
          requireSql(
            and(
              baseFilter,
              buildCursorCondition(
                { timestamp: head.timestamp, ledgerId: head.ledger_id },
                "after",
              ),
            ),
          ),
          "desc",
        );
        if (generation !== generationRef.current) {
          return;
        }

        const fresh = excludeKnownRows(rowsRef.current, result);
        if (fresh.length === 0) {
          return;
        }
        rowsRef.current = [...fresh, ...rowsRef.current];
        dispatch({ type: "PREPEND_ROWS", rows: fresh });
        return;
      }

      // Oldest-first appends only grow when nothing newer is still unloaded.
      if (hasMoreRef.current) {
        return;
      }
      const tail = current[current.length - 1];
      if (tail === undefined) {
        return;
      }
      const result = await queryLedgerRows(
        db,
        requireSql(
          and(
            baseFilter,
            buildCursorCondition(
              { timestamp: tail.timestamp, ledgerId: tail.ledger_id },
              "after",
            ),
          ),
        ),
        "asc",
        LEDGER_PAGE_SIZE + 1,
      );
      if (generation !== generationRef.current) {
        return;
      }

      const fresh = excludeKnownRows(
        rowsRef.current,
        result.slice(0, LEDGER_PAGE_SIZE),
      );
      const hasMore = result.length > LEDGER_PAGE_SIZE;
      const prevHasMore = hasMoreRef.current;
      hasMoreRef.current = hasMore;
      if (fresh.length === 0 && hasMore === prevHasMore) {
        return;
      }
      if (fresh.length > 0) {
        rowsRef.current = [...rowsRef.current, ...fresh];
      }
      dispatch({ type: "APPEND_ROWS", rows: fresh, hasMore });
    };

    const subscription = addDatabaseChangeListener(({ tableName }) => {
      if (tableName !== "ledger") {
        return;
      }
      if (generation !== generationRef.current) {
        return;
      }
      void syncIncremental().catch((error: unknown) => {
        if (generation !== generationRef.current) {
          return;
        }
        dispatch({ type: "SYNC_ERROR", error: toError(error) });
      });
    });

    void loadInitialPage().catch((error: unknown) => {
      if (generation !== generationRef.current) {
        return;
      }
      dispatch({ type: "LOAD_INITIAL_ERROR", error: toError(error) });
    });

    return () => {
      subscription.remove();
      generationRef.current += 1;
    };
  }, [db, characterId, needle, sortOrder]);

  const loadMore = useCallback(() => {
    if (
      !initialLoadedRef.current ||
      loadingMoreRef.current ||
      !hasMoreRef.current
    ) {
      return;
    }

    const current = rowsRef.current;
    const last = current[current.length - 1];
    if (last === undefined) {
      return;
    }

    const generation = generationRef.current;
    loadingMoreRef.current = true;
    dispatch({ type: "LOAD_MORE_START" });

    const where = requireSql(
      and(
        buildBaseFilter(characterId, needle),
        buildCursorCondition(
          { timestamp: last.timestamp, ledgerId: last.ledger_id },
          sortOrder === "desc" ? "before" : "after",
        ),
      ),
    );

    void queryLedgerRows(db, where, sortOrder, LEDGER_PAGE_SIZE + 1)
      .then((result) => {
        if (generation !== generationRef.current) {
          return;
        }

        const fresh = excludeKnownRows(
          rowsRef.current,
          result.slice(0, LEDGER_PAGE_SIZE),
        );
        const hasMore = result.length > LEDGER_PAGE_SIZE;
        rowsRef.current = [...rowsRef.current, ...fresh];
        hasMoreRef.current = hasMore;
        loadingMoreRef.current = false;
        dispatch({ type: "APPEND_ROWS", rows: fresh, hasMore });
      })
      .catch((error: unknown) => {
        if (generation !== generationRef.current) {
          return;
        }
        loadingMoreRef.current = false;
        dispatch({ type: "LOAD_MORE_ERROR", error: toError(error) });
      });
  }, [db, characterId, needle, sortOrder]);

  return {
    data: state.data,
    hasMore: state.hasMore,
    isReady: state.isReady,
    isLoadingMore: state.isLoadingMore,
    error: state.error,
    loadMore,
  };
};
