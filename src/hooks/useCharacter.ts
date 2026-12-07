import { activeCharacterWhere } from "@/db/repositories/txHelpers";
import type { Character } from "@/db/schema";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedRow } from "@/hooks/useWatchedQuery";

export const useCharacter = (characterId: number): QueryState<Character> =>
  useWatchedRow<Character>({
    tables: ["characters"],
    id: characterId,
    queryFn: (db) =>
      db.query.charactersTable.findFirst({
        where: activeCharacterWhere(characterId),
      }),
    idOf: (row) => row.character_id,
  });
