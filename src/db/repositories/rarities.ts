import {
  DEFAULT_RARITY_DEFINITIONS,
  isRarityColorKey,
} from "@/constants/rarity";
import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  itemsTable,
  RarityDefinition,
  rarityDefinitionsTable,
  storageLocationsTable,
} from "@/db/schema";
import {
  indexRaritiesByLowerName,
  RarityFormInput,
  RarityValidationError,
  validateRarityInput,
} from "@/utils/rarity";
import { and, asc, eq } from "drizzle-orm";
import { requireActiveCharacterInTx } from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

export class RarityValidationErrorException extends Error {
  readonly error: RarityValidationError;

  constructor(error: RarityValidationError) {
    super(`Rarity validation failed: ${error.code}`);
    this.name = "RarityValidationErrorException";
    this.error = error;
  }
}

export const loadCharacterRaritiesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): RarityDefinition[] =>
  tx
    .select()
    .from(rarityDefinitionsTable)
    .where(eq(rarityDefinitionsTable.character_id, characterId))
    .orderBy(
      asc(rarityDefinitionsTable.sort_order),
      asc(rarityDefinitionsTable.rarity_id),
    )
    .all();

export const findRarityByIdInTx = (
  tx: RepositoryTransaction,
  rarityId: number,
): RarityDefinition | undefined =>
  tx
    .select()
    .from(rarityDefinitionsTable)
    .where(eq(rarityDefinitionsTable.rarity_id, rarityId))
    .get();

/** Rejects a tier owned by another character; `null` (no rarity) passes through. */
export const requireCharacterRarityInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  rarityId: number | null,
): RarityDefinition | null => {
  if (rarityId === null) {
    return null;
  }
  const rarity = findRarityByIdInTx(tx, rarityId);
  if (rarity === undefined || rarity.character_id !== characterId) {
    throw new RarityValidationErrorException({ code: "not_found" });
  }
  return rarity;
};

const nextSortOrder = (rarities: readonly { sort_order: number }[]): number =>
  rarities.reduce((max, rarity) => Math.max(max, rarity.sort_order), -1) + 1;

const requireOwnedRarity = (
  rarities: readonly RarityDefinition[],
  rarityId: number,
): RarityDefinition => {
  const rarity = rarities.find((candidate) => candidate.rarity_id === rarityId);
  if (rarity === undefined) {
    throw new RarityValidationErrorException({ code: "not_found" });
  }
  return rarity;
};

/** Seeds the default tiers; call inside the character-creating transaction. */
export const seedDefaultRaritiesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): Map<string, number> => {
  const idByName = new Map<string, number>();
  for (const definition of DEFAULT_RARITY_DEFINITIONS) {
    const created = tx
      .insert(rarityDefinitionsTable)
      .values({ character_id: characterId, ...definition })
      .returning()
      .get();
    idByName.set(created.name, created.rarity_id);
  }
  return idByName;
};

export const addRarity = async (
  db: AppDatabase,
  characterId: number,
  input: RarityFormInput,
): Promise<number> =>
  db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const existing = loadCharacterRaritiesInTx(tx, characterId);
    const result = validateRarityInput(existing, null, input);
    if (!result.ok) {
      throw new RarityValidationErrorException(result.error);
    }
    return tx
      .insert(rarityDefinitionsTable)
      .values({
        character_id: characterId,
        name: result.name,
        color: result.color,
        sort_order: nextSortOrder(existing),
      })
      .returning()
      .get().rarity_id;
  });

export const updateRarity = async (
  db: AppDatabase,
  characterId: number,
  rarityId: number,
  input: RarityFormInput,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const existing = loadCharacterRaritiesInTx(tx, characterId);
    requireOwnedRarity(existing, rarityId);
    const result = validateRarityInput(existing, rarityId, input);
    if (!result.ok) {
      throw new RarityValidationErrorException(result.error);
    }
    tx.update(rarityDefinitionsTable)
      .set({ name: result.name, color: result.color })
      .where(
        and(
          eq(rarityDefinitionsTable.character_id, characterId),
          eq(rarityDefinitionsTable.rarity_id, rarityId),
        ),
      )
      .run();
  });
};

/** Clears the tier from every item and container (soft-deleted ones too) before the hard delete. */
export const deleteRarity = async (
  db: AppDatabase,
  characterId: number,
  rarityId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    requireCharacterRarityInTx(tx, characterId, rarityId);
    tx.update(itemsTable)
      .set({ rarity_id: null })
      .where(eq(itemsTable.rarity_id, rarityId))
      .run();
    tx.update(storageLocationsTable)
      .set({ rarity_id: null })
      .where(eq(storageLocationsTable.rarity_id, rarityId))
      .run();
    tx.delete(rarityDefinitionsTable)
      .where(eq(rarityDefinitionsTable.rarity_id, rarityId))
      .run();
  });
};

export const reorderRarities = async (
  db: AppDatabase,
  characterId: number,
  orderedIds: readonly number[],
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const existing = loadCharacterRaritiesInTx(tx, characterId);
    const existingIds = new Set(existing.map((rarity) => rarity.rarity_id));
    const orderedSet = new Set(orderedIds);
    if (
      orderedIds.length !== existing.length ||
      orderedSet.size !== orderedIds.length ||
      orderedIds.some((id) => !existingIds.has(id))
    ) {
      throw new RarityValidationErrorException({ code: "invalid_order" });
    }
    orderedIds.forEach((rarityId, index) => {
      tx.update(rarityDefinitionsTable)
        .set({ sort_order: index })
        .where(
          and(
            eq(rarityDefinitionsTable.character_id, characterId),
            eq(rarityDefinitionsTable.rarity_id, rarityId),
          ),
        )
        .run();
    });
  });
};

/**
 * The target character's tier matching the source tier's name, created on
 * demand so a transferred item keeps its rarity.
 */
export const remapItemRarityInTx = (
  tx: RepositoryTransaction,
  sourceRarityId: number | null,
  targetCharacterId: number,
): number | null => {
  if (sourceRarityId === null) {
    return null;
  }
  const sourceRarity = findRarityByIdInTx(tx, sourceRarityId);
  if (sourceRarity === undefined) {
    return null;
  }
  const targetRarities = loadCharacterRaritiesInTx(tx, targetCharacterId);
  const match = indexRaritiesByLowerName(targetRarities).get(
    sourceRarity.name.trim().toLowerCase(),
  );
  if (match !== undefined) {
    return match.rarity_id;
  }
  return tx
    .insert(rarityDefinitionsTable)
    .values({
      character_id: targetCharacterId,
      name: sourceRarity.name,
      color: isRarityColorKey(sourceRarity.color)
        ? sourceRarity.color
        : "neutral",
      sort_order: nextSortOrder(targetRarities),
    })
    .returning()
    .get().rarity_id;
};
