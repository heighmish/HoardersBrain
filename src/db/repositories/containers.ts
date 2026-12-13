import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Storage } from "@/db/schema";
import { storageLocationsTable } from "@/db/schema";
import { NonNegativeNumber } from "@/utils/numbers";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import {
  insertLedgerEntryInTx,
  type LedgerEntryInput,
} from "./ledger";
import {
  findActiveCharacterInTx,
  findActiveContainerInTx,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

export const DEFAULT_CONTAINER_NAME = "Equipped";

export type StorageInput = Omit<
  Storage,
  "storage_location_id" | "weight" | "deleted_at" | "max_capacity"
> & {
  max_capacity?: number | null;
};

const normalizeMaxCapacity = (
  value: number | null | undefined,
): number | null =>
  value !== undefined && value !== null && Number.isFinite(value) && value > 0
    ? value
    : null;

const DEFAULT_CONTAINER_VALUES = {
  name: DEFAULT_CONTAINER_NAME,
  description: null,
  weight: 0,
  is_fixed_weight: false,
  carrying: true,
  max_capacity: null,
  rarity: "Common",
  properties: null,
} as const;

export const insertContainerInTx = (
  tx: RepositoryTransaction,
  values: typeof storageLocationsTable.$inferInsert,
): Storage => tx.insert(storageLocationsTable).values(values).returning().get();

export const insertDefaultContainerInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): Storage =>
  insertContainerInTx(tx, {
    character_id: characterId,
    ...DEFAULT_CONTAINER_VALUES,
  });

/** The character's carrying container, created on demand. */
export const findOrCreateCarryingStorageInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): Storage => {
  const existing = tx
    .select()
    .from(storageLocationsTable)
    .where(
      and(
        eq(storageLocationsTable.character_id, characterId),
        eq(storageLocationsTable.carrying, true),
        isNull(storageLocationsTable.deleted_at),
      ),
    )
    .get();
  if (existing !== undefined) {
    return existing;
  }
  return insertDefaultContainerInTx(tx, characterId);
};

const insertContainerLedgerInTx = (
  tx: RepositoryTransaction,
  container: Storage,
  eventType: LedgerEntryInput["event_type"],
  verb: "Created" | "Deleted" | "Restored",
): void => {
  insertLedgerEntryInTx(tx, {
    character_id: container.character_id,
    kind: "container",
    event_type: eventType,
    storage_location_id: container.storage_location_id,
    message: `${verb} container ${container.name}`,
  });
};

export const createStorageContainer = async (
  db: AppDatabase,
  values: StorageInput & { weight: NonNegativeNumber },
): Promise<Storage> =>
  db.transaction((tx) => {
    const storage = insertContainerInTx(tx, {
      ...values,
      max_capacity: normalizeMaxCapacity(values.max_capacity),
    });

    insertContainerLedgerInTx(tx, storage, "container_created", "Created");

    return storage;
  });

export const updateStorageContainer = async (
  db: AppDatabase,
  storageId: number,
  values: StorageInput & { weight: NonNegativeNumber },
): Promise<void> => {
  await db
    .update(storageLocationsTable)
    .set({
      ...values,
      max_capacity: normalizeMaxCapacity(values.max_capacity),
    })
    .where(eq(storageLocationsTable.storage_location_id, storageId));
};

export const softDeleteStorageContainer = async (
  db: AppDatabase,
  storageId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    const container = findActiveContainerInTx(tx, storageId);
    if (container === undefined) {
      throw new Error("Container not found");
    }

    tx.update(storageLocationsTable)
      .set({ deleted_at: new Date() })
      .where(eq(storageLocationsTable.storage_location_id, storageId))
      .run();

    insertContainerLedgerInTx(tx, container, "container_deleted", "Deleted");
  });
};

export const restoreDeletedContainer = async (
  db: AppDatabase,
  storageId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    const container = tx
      .select()
      .from(storageLocationsTable)
      .where(
        and(
          eq(storageLocationsTable.storage_location_id, storageId),
          isNotNull(storageLocationsTable.deleted_at),
        ),
      )
      .get();
    if (container === undefined) {
      throw new Error("Container not found");
    }

    const character = findActiveCharacterInTx(tx, container.character_id);
    if (character === undefined) {
      throw new Error("Character not found");
    }

    tx.update(storageLocationsTable)
      .set({ deleted_at: null })
      .where(eq(storageLocationsTable.storage_location_id, storageId))
      .run();

    insertContainerLedgerInTx(tx, container, "container_restored", "Restored");
  });
};
