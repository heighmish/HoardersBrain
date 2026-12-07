import type { Storage } from "@/db/schema";
import { storageLocationsTable } from "@/db/schema";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedRow } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useContainer = (storageId: number): QueryState<Storage> =>
  useWatchedRow<Storage>({
    tables: ["storage_locations"],
    id: storageId,
    queryFn: (db) =>
      db.query.storageLocationsTable.findFirst({
        where: and(
          eq(storageLocationsTable.storage_location_id, storageId),
          isNull(storageLocationsTable.deleted_at),
        ),
      }),
    idOf: (row) => row.storage_location_id,
  });
