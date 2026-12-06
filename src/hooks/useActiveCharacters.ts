import { Character, charactersTable } from "@/db/schema";
import { LiveListResult, toLiveListResult } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { asc, isNull } from "drizzle-orm";

const EMPTY_CHARACTERS: Character[] = [];

export const useActiveCharacters = (): LiveListResult<Character> => {
  const query = useWatchedQuery({
    tables: ["characters"],
    queryFn: (db) =>
      db.query.charactersTable.findMany({
        where: isNull(charactersTable.deleted_at),
        orderBy: asc(charactersTable.character_id),
      }),
    initialData: EMPTY_CHARACTERS,
    deps: [],
  });

  return toLiveListResult(query);
};
