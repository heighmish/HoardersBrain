import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Character } from "@/db/schema";
import { charactersTable } from "@/db/schema";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { RepositoryTransaction } from "./repositories/txHelpers";

/** Active (not soft-deleted) character with this id. */
export const activeCharacterWhere = (characterId: number) =>
  and(
    eq(charactersTable.character_id, characterId),
    isNull(charactersTable.deleted_at),
  );

/** Lowest-id active character, or `undefined` when every character is deleted. */
export const findFirstActiveCharacter = (
  db: AppDatabase | RepositoryTransaction,
): Promise<Character | undefined> =>
  db.query.charactersTable.findFirst({
    where: isNull(charactersTable.deleted_at),
    orderBy: asc(charactersTable.character_id),
  });
