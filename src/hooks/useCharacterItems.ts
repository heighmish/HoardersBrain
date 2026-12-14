import type { Item } from "@/db/schema";
import { itemsTable } from "@/db/schema";
import type { LiveListResult } from "@/hooks/queryState";
import { useWatchedList } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useCharacterItems = (characterId: number): LiveListResult<Item> =>
  useWatchedList({
    tables: ["items"],
    queryFn: (db) =>
      db.query.itemsTable.findMany({
        where: and(
          eq(itemsTable.character_id, characterId),
          isNull(itemsTable.deleted_at),
        ),
      }),
    deps: [characterId],
  });
