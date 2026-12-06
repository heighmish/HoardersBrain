import type { Storage } from "@/db/schema";
import { storageLocationsTable } from "@/db/schema";
import { toQueryState } from "@/hooks/queryState";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useContainer = (storageId: number): QueryState<Storage> => {
  const query = useWatchedQuery<Storage | undefined>({
    tables: ["storage_locations"],
    queryFn: (db) =>
      db.query.storageLocationsTable.findFirst({
        where: and(
          eq(storageLocationsTable.storage_location_id, storageId),
          isNull(storageLocationsTable.deleted_at),
        ),
      }),
    initialData: undefined,
    deps: [storageId],
  });

  return toQueryState<Storage>(
    query,
    (row) => row.storage_location_id === storageId,
  );
};
