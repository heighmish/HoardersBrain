import { Item, itemsTable } from "@/db/schema";
import { LiveListResult, toLiveListResult } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

const EMPTY_ITEMS: Item[] = [];

export const useCharacterItems = (
  characterId: number,
): LiveListResult<Item> => {
  const query = useWatchedQuery({
    tables: ["items"],
    queryFn: (db) =>
      db.query.itemsTable.findMany({
        where: and(
          eq(itemsTable.character_id, characterId),
          isNull(itemsTable.deleted_at),
        ),
      }),
    initialData: EMPTY_ITEMS,
    deps: [characterId],
  });

  return toLiveListResult(query);
};
