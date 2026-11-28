import type { AppDatabase } from "@/db/DatabaseProvider";
import { charactersTable, Storage, storageLocationsTable } from "@/db/schema";
import { NonNegativeNumber } from "@/utils/numbers";
import {
  insertLedgerEntryInTransaction,
  RepositoryTransaction,
} from "./ledger";
import { and, eq, isNotNull, isNull } from "drizzle-orm";

export const DEFAULT_CONTAINER_NAME = "Equipped";

export type StorageInput = Omit<
  Storage,
  "storage_location_id" | "weight" | "deleted_at"
>;

const loadActiveContainerInTransaction = (
  tx: RepositoryTransaction,
  storageId: number,
): Storage | undefined =>
  tx
    .select()
    .from(storageLocationsTable)
    .where(
      and(
        eq(storageLocationsTable.storage_location_id, storageId),
        isNull(storageLocationsTable.deleted_at),
      ),
    )
    .get();

export const createStorageContainer = async (
  db: AppDatabase,
  values: StorageInput & { weight: NonNegativeNumber },
): Promise<Storage> =>
  db.transaction((tx) => {
    const storage = tx
      .insert(storageLocationsTable)
      .values(values)
      .returning()
      .get();
    if (storage === undefined) {
      throw new Error("Container insert failed");
    }

    insertLedgerEntryInTransaction(tx, {
      character_id: storage.character_id,
      kind: "container",
      event_type: "container_created",
      storage_location_id: storage.storage_location_id,
      message: `Created container ${storage.name}`,
    });

    return storage;
  });

export const updateStorageContainer = async (
  db: AppDatabase,
  storageId: number,
  values: StorageInput & { weight: NonNegativeNumber },
): Promise<void> => {
  await db
    .update(storageLocationsTable)
    .set(values)
    .where(eq(storageLocationsTable.storage_location_id, storageId));
};

export const softDeleteStorageContainer = async (
  db: AppDatabase,
  storageId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    const container = loadActiveContainerInTransaction(tx, storageId);
    if (container === undefined) {
      throw new Error("Container not found");
    }

    tx.update(storageLocationsTable)
      .set({ deleted_at: new Date() })
      .where(eq(storageLocationsTable.storage_location_id, storageId))
      .run();

    insertLedgerEntryInTransaction(tx, {
      character_id: container.character_id,
      kind: "container",
      event_type: "container_deleted",
      storage_location_id: container.storage_location_id,
      message: `Deleted container ${container.name}`,
    });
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

    const character = tx
      .select()
      .from(charactersTable)
      .where(
        and(
          eq(charactersTable.character_id, container.character_id),
          isNull(charactersTable.deleted_at),
        ),
      )
      .get();
    if (character === undefined) {
      throw new Error("Character not found");
    }

    tx.update(storageLocationsTable)
      .set({ deleted_at: null })
      .where(eq(storageLocationsTable.storage_location_id, storageId))
      .run();

    insertLedgerEntryInTransaction(tx, {
      character_id: container.character_id,
      kind: "container",
      event_type: "container_restored",
      storage_location_id: container.storage_location_id,
      message: `Restored container ${container.name}`,
    });
  });
};
