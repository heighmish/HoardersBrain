import { useDatabase } from "@/db/DatabaseProvider";
import { Storage, storageLocationsTable } from "@/db/schema";
import { LiveListResult, toLiveListResult } from "@/hooks/queryState";
import { and, eq, isNotNull } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useDeletedCharacterContainers = (
  characterId: number,
): LiveListResult<Storage> => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.storageLocationsTable.findMany({
      where: and(
        eq(storageLocationsTable.character_id, characterId),
        isNotNull(storageLocationsTable.deleted_at),
      ),
    }),
    [characterId],
  );

  return toLiveListResult(query);
};
