import {
  useDatabase,
  useDatabaseChangeSubscription,
} from "@/db/DatabaseProvider";
import type { AppDatabase, DatabaseTableName } from "@/db/DatabaseProvider";
import { toLiveListResult, toQueryState } from "@/hooks/queryState";
import type { LiveListResult, QueryState } from "@/hooks/queryState";
import type { DependencyList } from "react";
import { useEffect, useReducer, useRef } from "react";
import { toError } from "@/utils/errors";

export interface WatchedQueryResult<T> {
  data: T;
  error: Error | undefined;
  updatedAt: Date | undefined;
}

interface WatchedQueryOptions<T> {
  /** Tables whose changes re-run `queryFn`. */
  tables: readonly DatabaseTableName[];
  queryFn: (db: AppDatabase) => Promise<T>;
  initialData: T;
  /** Re-runs `queryFn` whenever an entry changes. */
  deps: DependencyList;
  /** Skips the query and its change subscription while false. */
  enabled?: boolean;
  /** Drops back to `initialData` as soon as `deps` change. */
  resetOnDepsChange?: boolean;
  /** Keeps the last loaded data when a refresh fails. */
  onErrorKeepData?: boolean;
}

interface WatchedRowOptions<T> {
  /** Tables whose changes re-run `queryFn`. */
  tables: readonly DatabaseTableName[];
  id: number;
  queryFn: (db: AppDatabase) => Promise<T | undefined>;
  idOf: (row: T) => number;
}

interface WatchedListOptions<T> {
  /** Tables whose changes re-run `queryFn`. */
  tables: readonly DatabaseTableName[];
  queryFn: (db: AppDatabase) => Promise<T[]>;
  /** Re-runs `queryFn` whenever an entry changes. Omit for a one-time load. */
  deps?: DependencyList;
}

type WatchedQueryState<T> = WatchedQueryResult<T>;

type WatchedQueryAction<T> =
  | { type: "RESET"; data: T }
  | { type: "LOADED"; data: T }
  | { type: "ERROR"; error: Error; keepData: boolean; fallbackData: T };

const createWatchedQueryState = <T>(data: T): WatchedQueryState<T> => ({
  data,
  error: undefined,
  updatedAt: undefined,
});

const watchedQueryReducer = <T>(
  state: WatchedQueryState<T>,
  action: WatchedQueryAction<T>,
): WatchedQueryState<T> => {
  switch (action.type) {
    case "RESET":
      if (
        state.updatedAt === undefined &&
        state.error === undefined &&
        Object.is(state.data, action.data)
      ) {
        return state;
      }
      return createWatchedQueryState(action.data);
    case "LOADED":
      // Clearing `error` here fixes Drizzle's live-query hook, which never
      // resets an error after a successful reload.
      return { data: action.data, error: undefined, updatedAt: new Date() };
    case "ERROR":
      return {
        data: action.keepData ? state.data : action.fallbackData,
        error: action.error,
        updatedAt: state.updatedAt,
      };
  }
};

// Assigns a stable, GC-safe identity token to each object/function so `deps`
// can be compared with React's `Object.is` semantics in a single effect dep
// (oxlint rejects non-literal dependency arrays) without JSON.stringify cost
// or Map/Set collisions.
const objectIds = new WeakMap<object, number>();
let nextObjectId = 1;

const getObjectId = (value: object): number => {
  let id = objectIds.get(value);
  if (id === undefined) {
    id = nextObjectId;
    nextObjectId += 1;
    objectIds.set(value, id);
  }
  return id;
};

const toDependencyKey = (value: unknown): string => {
  if (value === undefined) {
    return "undefined";
  }
  if (value === null) {
    return "null";
  }
  switch (typeof value) {
    case "string":
      return `string:${value}`;
    case "number":
      if (Number.isNaN(value)) {
        return "number:NaN";
      }
      return Object.is(value, -0) ? "number:-0" : `number:${value}`;
    case "boolean":
      return value ? "boolean:true" : "boolean:false";
    case "bigint":
      return `bigint:${value.toString()}`;
    case "object":
    case "function":
      return `ref:${getObjectId(value)}`;
    default:
      return `${typeof value}:${String(value)}`;
  }
};

const toDepsKey = (deps: DependencyList): string =>
  deps
    .map((dep) => {
      const key = toDependencyKey(dep);
      // Length-prefix so a dependency value can never smuggle the separator.
      return `${key.length}:${key}`;
    })
    .join("");

type QueryOutcome<T> =
  { status: "loaded"; data: T } | { status: "error"; error: Error };

// Query functions can throw synchronously. Funnelling through a resolved
// promise keeps the refresh path a plain `.then` chain: React Compiler bails
// out on `try`/`catch` blocks containing conditional returns.
const runQuery = <T>(
  db: AppDatabase,
  queryFn: (db: AppDatabase) => Promise<T>,
): Promise<QueryOutcome<T>> =>
  Promise.resolve()
    .then(() => queryFn(db))
    .then(
      (data): QueryOutcome<T> => ({ status: "loaded", data }),
      (error: unknown): QueryOutcome<T> => ({
        status: "error",
        error: toError(error),
      }),
    );

/**
 * Calls `onChange` whenever any of `tables` changes, at most once per frame.
 *
 * `onChange` is held in a ref so inline callbacks do not churn the
 * subscription.
 */
export const useTableChanges = (
  tables: readonly DatabaseTableName[],
  onChange: () => void,
  enabled = true,
): void => {
  useDatabaseChangeSubscription(tables, onChange, enabled);
};

/**
 * Live query built on the shared, frame-coalesced table-change bus.
 *
 * Runs once on mount, on `deps` changes (while `enabled`), and whenever a
 * watched table changes. A monotonic sequence plus a cancellation flag discard
 * stale results from unmounts and overlapping refreshes.
 */
export const useWatchedQuery = <T>({
  tables,
  queryFn,
  initialData,
  deps,
  enabled = true,
  resetOnDepsChange = false,
  onErrorKeepData = true,
}: WatchedQueryOptions<T>): WatchedQueryResult<T> => {
  const db = useDatabase();
  const [state, dispatch] = useReducer(
    watchedQueryReducer<T>,
    initialData,
    createWatchedQueryState<T>,
  );
  // Monotonic sequence so a slower refresh can never overwrite a newer one
  // when writes land in quick succession or the dependencies change.
  const requestSequenceRef = useRef(0);
  const refreshRef = useRef<(() => void) | null>(null);
  // `queryFn` and `initialData` are read at refresh time so callers can inline
  // them without resubscribing; only `deps` decide when a refresh is due.
  const latestRef = useRef({ db, queryFn, initialData, onErrorKeepData });

  // Declared before the refresh effect so it runs first in the same commit and
  // the refresh always observes this render's values.
  useEffect(() => {
    latestRef.current = { db, queryFn, initialData, onErrorKeepData };
  });

  // Every `deps` entry plus `enabled` decides when an initial refresh is due.
  const depsKey = toDepsKey(deps);

  useEffect(() => {
    if (resetOnDepsChange) {
      dispatch({ type: "RESET", data: latestRef.current.initialData });
    }

    if (!enabled) {
      refreshRef.current = null;
      return;
    }

    let cancelled = false;

    const refresh = (): void => {
      const sequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = sequence;
      const latest = latestRef.current;

      void runQuery(latest.db, latest.queryFn).then((outcome) => {
        if (cancelled || sequence !== requestSequenceRef.current) {
          return;
        }
        if (outcome.status === "loaded") {
          dispatch({ type: "LOADED", data: outcome.data });
          return;
        }
        dispatch({
          type: "ERROR",
          error: outcome.error,
          keepData: latest.onErrorKeepData,
          fallbackData: latest.initialData,
        });
      });
    };

    refreshRef.current = refresh;
    refresh();

    return () => {
      cancelled = true;
      // Invalidate any in-flight refresh so it cannot dispatch after cleanup.
      requestSequenceRef.current += 1;
      if (refreshRef.current === refresh) {
        refreshRef.current = null;
      }
    };
  }, [db, depsKey, enabled, resetOnDepsChange]);

  useTableChanges(
    tables,
    () => {
      refreshRef.current?.();
    },
    enabled,
  );

  return state;
};

/**
 * Single-row live query: `useWatchedQuery` plus the loading/missing/error
 * mapping shared by the id-scoped entity hooks.
 *
 * While `id` changes, a stale row from the previous id lingers in the query
 * data; `toQueryState` reports `loading` until the new row arrives.
 */
export const useWatchedRow = <T>({
  tables,
  id,
  queryFn,
  idOf,
}: WatchedRowOptions<T>): QueryState<T> => {
  const query = useWatchedQuery<T | undefined>({
    tables,
    queryFn,
    initialData: undefined,
    deps: [id],
  });

  return toQueryState<T>(query, (row) => idOf(row) === id);
};

// Shared identities for the collection hooks so callers never need their own
// `EMPTY_*` initial-data or default-deps arrays. `never[]` widens to any `T[]`
// inside the generic call, and nothing mutates either array.
const EMPTY_LIST: never[] = [];
const EMPTY_DEPS: DependencyList = Object.freeze([]);

/**
 * List live query: `useWatchedQuery` plus the `isReady` mapping shared by the
 * collection hooks.
 */
export const useWatchedList = <T>({
  tables,
  queryFn,
  deps = EMPTY_DEPS,
}: WatchedListOptions<T>): LiveListResult<T> => {
  const query = useWatchedQuery<T[]>({
    tables,
    queryFn,
    initialData: EMPTY_LIST,
    deps,
  });

  return toLiveListResult(query);
};
