import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Character, Storage } from "@/db/schema";
import { charactersTable, storageLocationsTable } from "@/db/schema";
import { and, eq, isNull, SQL } from "drizzle-orm";

export type RepositoryTransaction = Parameters<
  Parameters<AppDatabase["transaction"]>[0]
>[0];

/** The sort order one past the highest among `rows` (0 when empty). */
export const nextSortOrder = (
  rows: readonly { sort_order: number }[],
): number => rows.reduce((max, row) => Math.max(max, row.sort_order), -1) + 1;

/** Active (not soft-deleted) character with this id. */
export const activeCharacterWhere = (characterId: number) =>
  and(
    eq(charactersTable.character_id, characterId),
    isNull(charactersTable.deleted_at),
  );

export const findActiveCharacterInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): Character | undefined =>
  tx
    .select()
    .from(charactersTable)
    .where(activeCharacterWhere(characterId))
    .get();

export const requireActiveCharacterInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): Character => {
  const character = findActiveCharacterInTx(tx, characterId);
  if (character === undefined) {
    throw new Error("Character not found");
  }
  return character;
};

export const findActiveContainerInTx = (
  tx: RepositoryTransaction,
  storageId: number,
  characterId?: number,
): Storage | undefined => {
  const conditions: SQL[] = [
    eq(storageLocationsTable.storage_location_id, storageId),
    isNull(storageLocationsTable.deleted_at),
  ];
  if (characterId !== undefined) {
    conditions.push(eq(storageLocationsTable.character_id, characterId));
  }
  return tx
    .select()
    .from(storageLocationsTable)
    .where(and(...conditions))
    .get();
};

export const requireDestinationContainerInTx = (
  tx: RepositoryTransaction,
  storageId: number,
  characterId: number,
): Storage => {
  const container = findActiveContainerInTx(tx, storageId);
  if (container === undefined) {
    throw new Error("Destination container not found");
  }
  if (container.character_id !== characterId) {
    throw new Error("Destination container belongs to another character");
  }
  return container;
};
