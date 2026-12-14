import type { Storage } from "@/db/schema";
import { storageLocationsTable } from "@/db/schema";
import type { LiveListResult } from "@/hooks/queryState";
import { useWatchedList } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useCharacterContainers = (
  characterId: number,
): LiveListResult<Storage> =>
  useWatchedList({
    tables: ["storage_locations"],
    queryFn: (db) =>
      db.query.storageLocationsTable.findMany({
        where: and(
          eq(storageLocationsTable.character_id, characterId),
          isNull(storageLocationsTable.deleted_at),
        ),
      }),
    deps: [characterId],
  });
