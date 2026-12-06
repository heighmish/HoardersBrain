import { Storage, storageLocationsTable } from "@/db/schema";
import { LiveListResult, toLiveListResult } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

const EMPTY_CONTAINERS: Storage[] = [];

export const useCharacterContainers = (
  characterId: number,
): LiveListResult<Storage> => {
  const query = useWatchedQuery({
    tables: ["storage_locations"],
    queryFn: (db) =>
      db.query.storageLocationsTable.findMany({
        where: and(
          eq(storageLocationsTable.character_id, characterId),
          isNull(storageLocationsTable.deleted_at),
        ),
      }),
    initialData: EMPTY_CONTAINERS,
    deps: [characterId],
  });

  return toLiveListResult(query);
};
