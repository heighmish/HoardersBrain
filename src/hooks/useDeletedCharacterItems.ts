import { useDatabase } from "@/db/DatabaseProvider";
import { Item, itemsTable } from "@/db/schema";
import { LiveListResult, toLiveListResult } from "@/hooks/queryState";
import { and, eq, isNotNull } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useDeletedCharacterItems = (
  characterId: number,
): LiveListResult<Item> => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.itemsTable.findMany({
      where: and(
        eq(itemsTable.character_id, characterId),
        isNotNull(itemsTable.deleted_at),
      ),
    }),
    [characterId],
  );

  return toLiveListResult(query);
};
