import type { RarityDefinition } from "@/db/schema";
import { rarityDefinitionsTable } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { indexRaritiesByLowerName } from "@/utils/rarity";
import { asc, eq } from "drizzle-orm";
import { useMemo } from "react";

export interface CharacterRarities {
  rarities: readonly RarityDefinition[];
  byId: ReadonlyMap<number, RarityDefinition>;
  byLowerName: ReadonlyMap<string, RarityDefinition>;
  isReady: boolean;
  error: Error | undefined;
}

const EMPTY_RARITIES: readonly RarityDefinition[] = [];

/**
 * The character's rarity tiers in display order. Rows from the previous
 * character can linger for one render after the id changes, and those are
 * discarded wholesale rather than shown under the new character.
 */
export const useCharacterRarities = (
  characterId: number | null,
): CharacterRarities => {
  const { data, updatedAt, error } = useWatchedQuery<
    readonly RarityDefinition[]
  >({
    tables: ["rarity_definitions"],
    queryFn: (db) =>
      characterId === null
        ? Promise.resolve(EMPTY_RARITIES)
        : db.query.rarityDefinitionsTable.findMany({
            where: eq(rarityDefinitionsTable.character_id, characterId),
            orderBy: [
              asc(rarityDefinitionsTable.sort_order),
              asc(rarityDefinitionsTable.rarity_id),
            ],
          }),
    initialData: EMPTY_RARITIES,
    deps: [characterId],
    enabled: characterId !== null,
    resetOnDepsChange: true,
  });

  const fresh =
    characterId === null ||
    (updatedAt !== undefined &&
      data.every((row) => row.character_id === characterId));
  const rarities = characterId !== null && fresh ? data : EMPTY_RARITIES;

  const byId = useMemo(
    () => new Map(rarities.map((rarity) => [rarity.rarity_id, rarity])),
    [rarities],
  );
  const byLowerName = useMemo(
    () => indexRaritiesByLowerName(rarities),
    [rarities],
  );

  return {
    rarities,
    byId,
    byLowerName,
    isReady: fresh,
    error: characterId === null ? undefined : error,
  };
};
