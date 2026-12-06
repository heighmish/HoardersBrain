import type { Character } from "@/db/schema";
import { charactersTable } from "@/db/schema";
import { toQueryState } from "@/hooks/queryState";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useCharacter = (characterId: number): QueryState<Character> => {
  const query = useWatchedQuery<Character | undefined>({
    tables: ["characters"],
    queryFn: (db) =>
      db.query.charactersTable.findFirst({
        where: and(
          eq(charactersTable.character_id, characterId),
          isNull(charactersTable.deleted_at),
        ),
      }),
    initialData: undefined,
    deps: [characterId],
  });

  return toQueryState<Character>(
    query,
    (row) => row.character_id === characterId,
  );
};
