import { useDatabase } from "@/db/DatabaseProvider";
import { Storage, storageLocationsTable } from "@/db/schema";
import { and, eq, isNotNull } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useDeletedCharacterContainers = (
  characterId: number,
): { data: Storage[]; isReady: boolean; error: Error | undefined } => {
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

  return {
    data: query.data,
    isReady: query.updatedAt !== undefined,
    error: query.error,
  };
};
