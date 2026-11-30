import { useDatabase } from "@/db/DatabaseProvider";
import { ensureDefaultTagsForCharacter } from "@/db/repositories/tags";
import { Tag, tagsTable } from "@/db/schema";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { useEffect } from "react";

export const activeCharacterTagsQuery = (characterId: number) => ({
  where: and(
    or(eq(tagsTable.character_id, characterId), isNull(tagsTable.character_id)),
    isNull(tagsTable.deleted_at),
  ),
  orderBy: [asc(tagsTable.sort_order), asc(tagsTable.tag_id)],
});

export const useCharacterTags = (characterId: number): Tag[] => {
  const db = useDatabase();

  useEffect(() => {
    void ensureDefaultTagsForCharacter(db, characterId).catch(console.error);
  }, [db, characterId]);

  const query = useLiveQuery(
    db.query.tagsTable.findMany(activeCharacterTagsQuery(characterId)),
    [characterId],
  );

  return query.data;
};
