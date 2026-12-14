import type { Character } from "@/db/schema";
import { charactersTable } from "@/db/schema";
import type { LiveListResult } from "@/hooks/queryState";
import { useWatchedList } from "@/hooks/useWatchedQuery";
import { asc, isNull } from "drizzle-orm";

export const useActiveCharacters = (): LiveListResult<Character> =>
  useWatchedList({
    tables: ["characters"],
    queryFn: (db) =>
      db.query.charactersTable.findMany({
        where: isNull(charactersTable.deleted_at),
        orderBy: asc(charactersTable.character_id),
      }),
  });
