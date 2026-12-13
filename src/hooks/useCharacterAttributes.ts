import {
  activeCharacterAttributesWhere,
  ATTRIBUTE_ORDER_BY,
} from "@/db/repositories/attributes";
import type { AttributeDefinition } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";

const EMPTY_ATTRIBUTES: AttributeDefinition[] = [];

export const useCharacterAttributes = (
  characterId: number,
): AttributeDefinition[] => {
  const query = useWatchedQuery({
    tables: ["attribute_definitions"],
    queryFn: (queryDb) =>
      queryDb.query.attributeDefinitionsTable.findMany({
        where: activeCharacterAttributesWhere(characterId),
        orderBy: ATTRIBUTE_ORDER_BY,
      }),
    initialData: EMPTY_ATTRIBUTES,
    deps: [characterId],
  });

  return query.data;
};
