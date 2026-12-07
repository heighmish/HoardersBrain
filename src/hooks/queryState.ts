import type { WatchedQueryResult } from "@/hooks/useWatchedQuery";

export type QueryState<T> =
  | { status: "loading" }
  | { status: "error"; error: Error }
  | { status: "missing" }
  | { status: "ready"; data: T };

export type LiveListResult<T> = {
  data: T[];
  isReady: boolean;
  error: Error | undefined;
};

export const toLiveListResult = <T>(
  query: WatchedQueryResult<T[]>,
): LiveListResult<T> => ({
  data: query.data,
  isReady: query.updatedAt !== undefined,
  error: query.error,
});

/**
 * Maps a watched query result onto an explicit state machine.
 *
 * The `matchesId` guard covers the window where a live query still holds the
 * previous row while the id prop has already changed.
 */
export const toQueryState = <T>(
  query: WatchedQueryResult<T | undefined>,
  matchesId: (row: T) => boolean,
): QueryState<T> => {
  if (query.error !== undefined) {
    return { status: "error", error: query.error };
  }

  if (query.updatedAt === undefined) {
    return { status: "loading" };
  }

  if (query.data === undefined) {
    return { status: "missing" };
  }

  if (!matchesId(query.data)) {
    return { status: "loading" };
  }

  return { status: "ready", data: query.data };
};
