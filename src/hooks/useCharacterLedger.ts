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

const LEDGER_PAGE_SIZE = 20;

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
  | { type: "LOAD_MORE_START" }
  | { type: "APPEND_ROWS"; rows: Ledger[]; hasMore: boolean }
  | { type: "SYNC_ROWS"; rows: Ledger[]; hasMore?: boolean }
  | { type: "LOAD_ERROR"; error: Error }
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
    case "SYNC_ROWS":
      return {
        ...state,
        data: action.rows,
        ...(action.hasMore === undefined ? {} : { hasMore: action.hasMore }),
        error: undefined,
      };
    case "LOAD_ERROR":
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
  const cmp = direction === "before" ? lt : gt;

  if (cursor.timestamp !== null) {
    const sameTimestamp = and(
      eq(ledgerTable.timestamp, cursor.timestamp),
      cmp(ledgerTable.ledger_id, cursor.ledgerId),
    );
    return requireSql(
      direction === "before"
        ? or(
            cmp(ledgerTable.timestamp, cursor.timestamp),
            sameTimestamp,
            isNull(ledgerTable.timestamp),
          )
        : or(cmp(ledgerTable.timestamp, cursor.timestamp), sameTimestamp),
    );
  }

  return requireSql(
    direction === "before"
      ? and(
          isNull(ledgerTable.timestamp),
          cmp(ledgerTable.ledger_id, cursor.ledgerId),
        )
      : or(
          isNotNull(ledgerTable.timestamp),
          and(
            isNull(ledgerTable.timestamp),
            cmp(ledgerTable.ledger_id, cursor.ledgerId),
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

// In-place coalescing (e.g. `Used Arrows x2`) mutates a row without changing
// its id, so syncing must diff the row fields before skipping a state update.
const hasLedgerRowChanged = (prev: Ledger, next: Ledger): boolean =>
  prev.timestamp !== next.timestamp ||
  prev.message !== next.message ||
  prev.kind !== next.kind ||
  prev.character_id !== next.character_id ||
  prev.quantity_delta !== next.quantity_delta ||
  prev.copper_delta !== next.copper_delta ||
  prev.note !== next.note ||
  prev.event_type !== next.event_type ||
  prev.storage_location_id !== next.storage_location_id ||
  prev.item_id !== next.item_id;

const queryFromCursor = (
  db: AppDatabase,
  baseFilter: SQL,
  cursor: LedgerCursor,
  direction: "before" | "after",
  sortOrder: LedgerSortOrder,
  limit?: number,
): Promise<Ledger[]> =>
  queryLedgerRows(
    db,
    requireSql(and(baseFilter, buildCursorCondition(cursor, direction))),
    sortOrder,
    limit,
  );

// Fetches rows strictly newer than the cursor plus the cursor row itself so
// incremental sync can detect in-place coalescing updates on the boundary row.
const queryNewerFromCursorInclusive = (
  db: AppDatabase,
  baseFilter: SQL,
  cursor: LedgerCursor,
  sortOrder: LedgerSortOrder,
  limit?: number,
): Promise<Ledger[]> =>
  queryLedgerRows(
    db,
    requireSql(
      and(
        baseFilter,
        requireSql(
          or(
            buildCursorCondition(cursor, "after"),
            eq(ledgerTable.ledger_id, cursor.ledgerId),
          ),
        ),
      ),
    ),
    sortOrder,
    limit,
  );

const paginateResult = (
  existing: Ledger[],
  result: Ledger[],
): { rows: Ledger[]; hasMore: boolean } => ({
  rows: excludeKnownRows(existing, result.slice(0, LEDGER_PAGE_SIZE)),
  hasMore: result.length > LEDGER_PAGE_SIZE,
});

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
  const syncSeqRef = useRef(0);
  const initialLoadedRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const rowsRef = useRef<Ledger[]>([]);
  const hasMoreRef = useRef(false);

  useEffect(() => {
    generationRef.current += 1;
    syncSeqRef.current += 1;
    const generation = generationRef.current;
    initialLoadedRef.current = false;
    loadingMoreRef.current = false;
    rowsRef.current = [];
    hasMoreRef.current = false;

    const baseFilter = buildBaseFilter(characterId, needle);

    const loadInitialPage = async (): Promise<void> => {
      syncSeqRef.current += 1;
      const syncSeq = syncSeqRef.current;

      const result = await queryLedgerRows(
        db,
        baseFilter,
        sortOrder,
        LEDGER_PAGE_SIZE + 1,
      );
      if (
        generation !== generationRef.current ||
        syncSeq !== syncSeqRef.current
      ) {
        return;
      }

      const { rows, hasMore } = paginateResult([], result);
      rowsRef.current = rows;
      hasMoreRef.current = hasMore;
      initialLoadedRef.current = true;
      dispatch({ type: "LOAD_INITIAL_SUCCESS", rows, hasMore });
    };

    const syncIncremental = async (): Promise<void> => {
      syncSeqRef.current += 1;
      const syncSeq = syncSeqRef.current;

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
        const result = await queryNewerFromCursorInclusive(
          db,
          baseFilter,
          { timestamp: head.timestamp, ledgerId: head.ledger_id },
          "desc",
        );
        if (
          generation !== generationRef.current ||
          syncSeq !== syncSeqRef.current
        ) {
          return;
        }

        // Read after the await: `loadMore` may have appended rows meanwhile.
        const latestRows = rowsRef.current;
        const updatedHead = result.find(
          (row) => row.ledger_id === head.ledger_id,
        );
        const fresh = excludeKnownRows(latestRows, result);
        const headChanged =
          updatedHead === undefined || hasLedgerRowChanged(head, updatedHead);
        if (!headChanged && fresh.length === 0) {
          return;
        }

        const nextBase =
          latestRows[0]?.ledger_id === head.ledger_id
            ? updatedHead === undefined
              ? latestRows.slice(1)
              : [updatedHead, ...latestRows.slice(1)]
            : latestRows;
        const nextRows = [...fresh, ...nextBase];

        if (nextRows.length === 0 && hasMoreRef.current) {
          await loadInitialPage();
          return;
        }

        rowsRef.current = nextRows;
        dispatch({ type: "SYNC_ROWS", rows: nextRows });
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
      const result = await queryNewerFromCursorInclusive(
        db,
        baseFilter,
        { timestamp: tail.timestamp, ledgerId: tail.ledger_id },
        "asc",
        // 1 slot for the tail itself + a page of new rows + 1 for hasMore.
        LEDGER_PAGE_SIZE + 2,
      );
      if (
        generation !== generationRef.current ||
        syncSeq !== syncSeqRef.current
      ) {
        return;
      }

      const latestRows = rowsRef.current;
      const updatedTail = result.find(
        (row) => row.ledger_id === tail.ledger_id,
      );
      const nonTail = result.filter((row) => row.ledger_id !== tail.ledger_id);
      const { rows: fresh, hasMore } = paginateResult(latestRows, nonTail);
      const tailChanged =
        updatedTail === undefined || hasLedgerRowChanged(tail, updatedTail);
      if (
        !tailChanged &&
        fresh.length === 0 &&
        hasMore === hasMoreRef.current
      ) {
        return;
      }

      const lastRow = latestRows[latestRows.length - 1];
      const nextBase =
        lastRow?.ledger_id === tail.ledger_id
          ? updatedTail === undefined
            ? latestRows.slice(0, -1)
            : [...latestRows.slice(0, -1), updatedTail]
          : latestRows;
      const nextRows = [...nextBase, ...fresh];

      rowsRef.current = nextRows;
      hasMoreRef.current = hasMore;
      dispatch({ type: "SYNC_ROWS", rows: nextRows, hasMore });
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
      dispatch({ type: "LOAD_ERROR", error: toError(error) });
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

    void queryFromCursor(
      db,
      buildBaseFilter(characterId, needle),
      { timestamp: last.timestamp, ledgerId: last.ledger_id },
      sortOrder === "desc" ? "before" : "after",
      sortOrder,
      LEDGER_PAGE_SIZE + 1,
    )
      .then((result) => {
        if (generation !== generationRef.current) {
          return;
        }

        const { rows: fresh, hasMore } = paginateResult(
          rowsRef.current,
          result,
        );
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
        dispatch({ type: "LOAD_ERROR", error: toError(error) });
      });
  }, [db, characterId, needle, sortOrder]);

  return { ...state, loadMore };
};
