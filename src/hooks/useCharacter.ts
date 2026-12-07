import { activeCharacterWhere } from "@/db/queries";
import type { Character } from "@/db/schema";
import { toQueryState } from "@/hooks/queryState";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";

export const useCharacter = (characterId: number): QueryState<Character> => {
  const query = useWatchedQuery<Character | undefined>({
    tables: ["characters"],
    queryFn: (db) =>
      db.query.charactersTable.findFirst({
        where: activeCharacterWhere(characterId),
      }),
    initialData: undefined,
    deps: [characterId],
  });

  return toQueryState<Character>(
    query,
    (row) => row.character_id === characterId,
  );
};
