import { AttributeDefinition, attributeDefinitionsTable } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, asc, eq, isNull, or } from "drizzle-orm";

const EMPTY_ATTRIBUTES: AttributeDefinition[] = [];

const activeCharacterAttributesQuery = (characterId: number) => ({
  where: and(
    or(
      eq(attributeDefinitionsTable.character_id, characterId),
      isNull(attributeDefinitionsTable.character_id),
    ),
    isNull(attributeDefinitionsTable.deleted_at),
  ),
  orderBy: [
    asc(attributeDefinitionsTable.sort_order),
    asc(attributeDefinitionsTable.name),
  ],
});

export const useCharacterAttributes = (
  characterId: number,
): AttributeDefinition[] => {
  const query = useWatchedQuery({
    tables: ["attribute_definitions"],
    queryFn: (queryDb) =>
      queryDb.query.attributeDefinitionsTable.findMany(
        activeCharacterAttributesQuery(characterId),
      ),
    initialData: EMPTY_ATTRIBUTES,
    deps: [characterId],
  });

  return query.data;
};
