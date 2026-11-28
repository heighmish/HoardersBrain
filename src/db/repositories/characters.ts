import type { AppDatabase } from "@/db/DatabaseProvider";
import { loadSampleData } from "@/db/sampleData";
import {
  Character,
  charactersTable,
  ledgerTable,
  storageLocationsTable,
} from "@/db/schema";
import { DEFAULT_CONTAINER_NAME } from "./containers";
import { trimmedNoteOrNull } from "./ledger";
import { seedDefaultTagsInTransaction } from "./tags";
import { formatPurseSummary, purseToCopper } from "@/utils/currency";
import { formatSignedCopper } from "@/utils/ledger";
import { NonNegativeInt, PositiveInt } from "@/utils/numbers";
import { and, asc, eq, isNull } from "drizzle-orm";

const findActiveCharacterById = async (
  db: AppDatabase,
  characterId: number,
): Promise<Character | undefined> =>
  db.query.charactersTable.findFirst({
    where: and(
      eq(charactersTable.character_id, characterId),
      isNull(charactersTable.deleted_at),
    ),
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

  const fallback = await db.query.charactersTable.findFirst({
    where: isNull(charactersTable.deleted_at),
    orderBy: asc(charactersTable.character_id),
  });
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

    tx.insert(storageLocationsTable)
      .values({
        character_id: created.character_id,
        name: DEFAULT_CONTAINER_NAME,
        description: null,
        weight: 0,
        is_fixed_weight: false,
        carrying: true,
        rarity: "Common",
        properties: null,
      })
      .run();

    seedDefaultTagsInTransaction(tx, created.character_id);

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

  return db.query.charactersTable.findFirst({
    where: isNull(charactersTable.deleted_at),
    orderBy: asc(charactersTable.character_id),
  });
};

export const updateCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  values: {
    copper: NonNegativeInt;
    silver: NonNegativeInt;
    gold: NonNegativeInt;
    platinum: NonNegativeInt;
  },
  note?: string,
): Promise<void> => {
  await db.transaction((tx) => {
    const previous = tx
      .select()
      .from(charactersTable)
      .where(
        and(
          eq(charactersTable.character_id, characterId),
          isNull(charactersTable.deleted_at),
        ),
      )
      .get();
    if (previous === undefined) {
      throw new Error("Character not found");
    }

    const changed =
      previous.platinum !== values.platinum ||
      previous.gold !== values.gold ||
      previous.silver !== values.silver ||
      previous.copper !== values.copper;
    if (!changed) {
      return;
    }

    tx.update(charactersTable)
      .set(values)
      .where(eq(charactersTable.character_id, characterId))
      .run();

    const copperDelta =
      purseToCopper(values) -
      purseToCopper({
        platinum: previous.platinum,
        gold: previous.gold,
        silver: previous.silver,
        copper: previous.copper,
      });
    const normalizedNote = trimmedNoteOrNull(note);
    const noteSuffix = normalizedNote === null ? "" : ` — ${normalizedNote}`;
    const summary =
      copperDelta !== 0
        ? formatSignedCopper(copperDelta)
        : formatPurseSummary(values);

    tx.insert(ledgerTable)
      .values({
        character_id: characterId,
        kind: "currency",
        event_type: "currency_adjusted",
        copper_delta: copperDelta,
        note: normalizedNote,
        message: `Adjusted purse (${summary})${noteSuffix}`,
      })
      .run();
  });
};

export const updateCharacterSettings = async (
  db: AppDatabase,
  characterId: number,
  values: { max_encumbrance: PositiveInt; weight_tracking: boolean },
): Promise<void> => {
  await db
    .update(charactersTable)
    .set(values)
    .where(eq(charactersTable.character_id, characterId));
};
