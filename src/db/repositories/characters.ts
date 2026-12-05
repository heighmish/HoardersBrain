import type { AppDatabase } from "@/db/DatabaseProvider";
import { loadSampleData } from "@/db/sampleData";
import { Character, charactersTable } from "@/db/schema";
import { insertDefaultContainerInTx } from "./containers";
import {
  loadWalletInTx,
  seedDefaultCurrenciesInTx,
  writePurseInTx,
} from "./currencies";
import {
  formatNoteSuffix,
  insertLedgerEntryInTransaction,
  trimmedNoteOrNull,
} from "./ledger";
import { seedDefaultTagsInTransaction } from "./tags";
import { requireActiveCharacterInTx } from "./txHelpers";
import {
  type CoinDenomination,
  formatPurseSummary,
  formatSignedLedgerCopper,
} from "@/utils/currency";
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

    insertDefaultContainerInTx(tx, created.character_id);
    seedDefaultTagsInTransaction(tx, created.character_id);
    seedDefaultCurrenciesInTx(tx, created.character_id);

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

/** Sets each active currency's balance to the given count (missing → 0). */
export const updateCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  values: Readonly<Record<CoinDenomination, NonNegativeInt>>,
  note?: string,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const wallet = loadWalletInTx(tx, characterId);

    const changed = wallet.definitions.some(
      ({ abbreviation }) =>
        (values[abbreviation] ?? 0) !== (wallet.purse[abbreviation] ?? 0),
    );
    if (!changed) {
      return;
    }

    const valueDelta = writePurseInTx(tx, characterId, wallet, values);
    const normalizedNote = trimmedNoteOrNull(note);
    const summary =
      valueDelta !== 0
        ? formatSignedLedgerCopper(wallet.system, valueDelta)
        : formatPurseSummary(wallet.system, values);

    insertLedgerEntryInTransaction(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: "currency_adjusted",
      // 0 means only non-exchangeable coins moved; store null so no label shows.
      value_delta: valueDelta === 0 ? null : valueDelta,
      note: normalizedNote,
      message: `Adjusted purse (${summary})${formatNoteSuffix(normalizedNote)}`,
    });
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
