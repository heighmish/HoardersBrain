import type { AppDatabase } from "@/db/DatabaseProvider";
import { loadSampleData } from "@/db/sampleData";
import { Character, charactersTable } from "@/db/schema";
import type { EncumbranceBandLike } from "@/utils/encumbrance";
import { insertDefaultContainerInTx } from "./containers";
import { seedDefaultCurrenciesInTx } from "./currencies";
import {
  replaceCharacterEncumbranceBandsInTx,
  seedDefaultEncumbranceBandsInTx,
} from "./encumbrance";
import { seedDefaultTagsInTx } from "./tags";
import { activeCharacterWhere, RepositoryTransaction } from "./txHelpers";
import { PositiveInt } from "@/utils/numbers";
import { asc, eq, isNull } from "drizzle-orm";

const findActiveCharacterById = async (
  db: AppDatabase,
  characterId: number,
): Promise<Character | undefined> =>
  db.query.charactersTable.findFirst({
    where: activeCharacterWhere(characterId),
  });

/** Lowest-id active character, or `undefined` when every character is deleted. */
const findFirstActiveCharacter = (
  db: AppDatabase | RepositoryTransaction,
): Promise<Character | undefined> =>
  db.query.charactersTable.findFirst({
    where: isNull(charactersTable.deleted_at),
    orderBy: asc(charactersTable.character_id),
  });

export const resolveOrSeedInitialCharacter = async (
  db: AppDatabase,
  preferredCharacterId: number | null,
): Promise<{ id: number; name: string; shouldPersist: boolean }> => {
  if (preferredCharacterId !== null) {
    const preferred = await findActiveCharacterById(db, preferredCharacterId);
    if (preferred !== undefined) {
      return {
        id: preferred.character_id,
        name: preferred.name,
        shouldPersist: false,
      };
    }
  }

  const fallback = await findFirstActiveCharacter(db);
  if (fallback !== undefined) {
    return {
      id: fallback.character_id,
      name: fallback.name,
      shouldPersist: true,
    };
  }

  const sample = await loadSampleData(db);
  return {
    id: sample.id,
    name: sample.name,
    shouldPersist: true,
  };
};

export const createCharacterWithDefaultContainer = async (
  db: AppDatabase,
  name: string,
): Promise<{ id: number; name: string }> =>
  db.transaction((tx) => {
    const created = tx
      .insert(charactersTable)
      .values({ name: name.trim() })
      .returning()
      .get();

    insertDefaultContainerInTx(tx, created.character_id);
    seedDefaultTagsInTx(tx, created.character_id);
    seedDefaultCurrenciesInTx(tx, created.character_id);
    seedDefaultEncumbranceBandsInTx(tx, created.character_id);

    return { id: created.character_id, name: created.name };
  });

export const renameCharacter = async (
  db: AppDatabase,
  characterId: number,
  name: string,
): Promise<void> => {
  await db
    .update(charactersTable)
    .set({ name: name.trim() })
    .where(eq(charactersTable.character_id, characterId));
};

export const softDeleteCharacter = async (
  db: AppDatabase,
  characterId: number,
): Promise<Character | undefined> => {
  await db
    .update(charactersTable)
    .set({ deleted_at: new Date() })
    .where(eq(charactersTable.character_id, characterId));

  return findFirstActiveCharacter(db);
};

interface UpdateCharacterSettingsInput {
  max_encumbrance: PositiveInt;
  weight_tracking: boolean;
  encumbrance_stat_name?: string | null;
  encumbrance_stat_value?: PositiveInt | null;
  encumbrance_stat_multiplier?: number | null;
  bands?: readonly EncumbranceBandLike[];
}

export const updateCharacterSettings = async (
  db: AppDatabase,
  characterId: number,
  values: UpdateCharacterSettingsInput,
): Promise<void> => {
  await db.transaction((tx) => {
    const { bands, ...characterFields } = values;
    const set: Partial<typeof charactersTable.$inferInsert> = {
      max_encumbrance: characterFields.max_encumbrance,
      weight_tracking: characterFields.weight_tracking,
    };
    if (characterFields.encumbrance_stat_name !== undefined) {
      set.encumbrance_stat_name = characterFields.encumbrance_stat_name;
    }
    if (characterFields.encumbrance_stat_value !== undefined) {
      set.encumbrance_stat_value = characterFields.encumbrance_stat_value;
    }
    if (characterFields.encumbrance_stat_multiplier !== undefined) {
      set.encumbrance_stat_multiplier =
        characterFields.encumbrance_stat_multiplier;
    }

    tx.update(charactersTable)
      .set(set)
      .where(eq(charactersTable.character_id, characterId))
      .run();

    if (bands !== undefined) {
      replaceCharacterEncumbranceBandsInTx(tx, characterId, bands);
    }
  });
};
