import { useDatabase } from "@/db/DatabaseProvider";
import { Character, charactersTable } from "@/db/schema";
import { LiveListResult, toLiveListResult } from "@/hooks/queryState";
import { asc, isNull } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useActiveCharacters = (): LiveListResult<Character> => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.charactersTable.findMany({
      where: isNull(charactersTable.deleted_at),
      orderBy: asc(charactersTable.character_id),
    }),
    [],
  );

  return toLiveListResult(query);
};
