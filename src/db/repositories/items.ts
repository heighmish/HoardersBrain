import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  charactersTable,
  Item,
  itemsTable,
  itemTagsTable,
  LedgerEventType,
  storageLocationsTable,
  tagsTable,
} from "@/db/schema";
import { insertDefaultContainerInTx } from "./containers";
import { upsertItemTemplateInTx } from "./itemTemplates";
import {
  formatNoteSuffix,
  insertLedgerEntryInTransaction,
  tryCoalesceItemUseInTx,
} from "./ledger";
import { remapItemTagsInTransaction, setItemTagsInTransaction } from "./tags";
import {
  findActiveCharacterInTx,
  findActiveContainerInTx,
  requireActiveCharacterInTx,
  requireDestinationContainerInTx,
  trimmedOrNull,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";
import {
  amountToCopper,
  CoinDenomination,
  creditPurse,
  deductFromPurse,
  formatCopperInDenomination,
  toCoinPurse,
} from "@/utils/currency";
import { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";

export type ItemDetails = Pick<
  Item,
  "name" | "description" | "rarity" | "value_currency" | "properties"
> & {
  weight: NonNegativeNumber;
  quantity: PositiveInt;
  value: NonNegativeNumber | null;
};

export type ItemCreateInput = Omit<
  typeof itemsTable.$inferInsert,
  "item_id" | "deleted_at" | "weight" | "quantity" | "value"
> & {
  weight: NonNegativeNumber;
  quantity: PositiveInt;
  value: NonNegativeNumber | null;
};

const loadItemByIdInTransaction = (
  tx: RepositoryTransaction,
  itemId: number,
): Item | undefined =>
  tx
    .select()
    .from(itemsTable)
    .where(and(eq(itemsTable.item_id, itemId), isNull(itemsTable.deleted_at)))
    .get();

const requireActiveItemInTx = (
  tx: RepositoryTransaction,
  itemId: number,
): Item => {
  const item = loadItemByIdInTransaction(tx, itemId);
  if (item === undefined) {
    throw new Error("Item not found");
  }
  return item;
};

const formatItemQty = (name: string, quantity: number): string =>
  quantity > 1 ? `${name} x${quantity}` : name;

type ItemLedgerEntry = {
  event_type: LedgerEventType;
  quantity_delta?: number | null;
  copper_delta?: number | null;
  note?: string | null;
  message: string;
  character_id?: number;
  storage_location_id?: number | null;
};

const insertItemLedgerInTx = (
  tx: RepositoryTransaction,
  item: Item,
  entry: ItemLedgerEntry,
): void => {
  insertLedgerEntryInTransaction(tx, {
    character_id: entry.character_id ?? item.character_id,
    kind: "item",
    event_type: entry.event_type,
    item_id: item.item_id,
    storage_location_id: entry.storage_location_id ?? item.storage_location_id,
    quantity_delta: entry.quantity_delta,
    copper_delta: entry.copper_delta,
    note: entry.note,
    message: entry.message,
  });
};

const findOrCreateCarryingStorageInTransaction = (
  tx: RepositoryTransaction,
  characterId: number,
) => {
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

export type ItemAcquisition =
  | { kind: "looted" | "found"; note?: string }
  | {
      kind: "bought";
      amount: NonNegativeNumber;
      denomination: CoinDenomination;
      deductFromPurse: boolean;
      note?: string;
    };

export type ItemRemoval =
  | {
      kind: "sold";
      quantity: PositiveInt;
      amount: NonNegativeNumber;
      denomination: CoinDenomination;
      addToPurse: boolean;
      note?: string;
    }
  | {
      kind: "dropped";
      quantity: PositiveInt;
      note?: string;
    };

const formatLedgerAcquisition = (
  name: string,
  quantity: number,
  acquisition: ItemAcquisition,
  costCp: number,
  deducted: boolean,
): string => {
  const qtyLabel = `${name} x${quantity}`;
  const noteSuffix = formatNoteSuffix(acquisition.note);

  if (acquisition.kind !== "bought") {
    const label = acquisition.kind === "looted" ? "Looted" : "Found";
    return `${label} ${qtyLabel}${noteSuffix}`;
  }

  const costPart =
    costCp > 0
      ? formatCopperInDenomination(costCp, acquisition.denomination)
      : "0 gp";
  if (costCp > 0 && !deducted) {
    return `Bought ${qtyLabel} (${costPart}, not deducted${noteSuffix})`;
  }
  return `Bought ${qtyLabel} for ${costPart}${noteSuffix}`;
};

export const createItem = async (
  db: AppDatabase,
  values: ItemCreateInput,
  tagIds?: readonly number[],
  acquisition?: ItemAcquisition,
  options?: {
    saveToLibrary?: boolean;
    templateWeight?: NonNegativeNumber;
  },
): Promise<Item> =>
  db.transaction((tx) => {
    const created = tx.insert(itemsTable).values(values).returning().get();
    if (tagIds !== undefined && tagIds.length > 0) {
      setItemTagsInTransaction(tx, created.item_id, tagIds);
    }
    if (options?.saveToLibrary === true) {
      const nameByTagId = new Map(
        (tagIds !== undefined && tagIds.length > 0
          ? tx
              .select({ tag_id: tagsTable.tag_id, name: tagsTable.name })
              .from(tagsTable)
              .where(
                and(
                  inArray(tagsTable.tag_id, [...tagIds]),
                  isNull(tagsTable.deleted_at),
                ),
              )
              .all()
          : []
        ).map((row) => [row.tag_id, row.name] as const),
      );
      const tagNames = Array.from(
        new Set(
          (tagIds ?? [])
            .map((tagId) => nameByTagId.get(tagId))
            .filter((name): name is string => name !== undefined),
        ),
      );
      upsertItemTemplateInTx(tx, {
        name: values.name,
        description: values.description ?? null,
        weight: options.templateWeight ?? values.weight,
        rarity: values.rarity ?? "Common",
        value: values.value,
        value_currency: values.value_currency ?? null,
        default_tags: tagNames,
      });
    }

    if (acquisition !== undefined) {
      const costCp =
        acquisition.kind === "bought"
          ? amountToCopper(acquisition.amount, acquisition.denomination)
          : 0;
      let deducted = false;
      if (
        acquisition.kind === "bought" &&
        acquisition.deductFromPurse &&
        costCp > 0
      ) {
        const character = findActiveCharacterInTx(tx, values.character_id);
        if (character !== undefined) {
          const result = deductFromPurse(
            toCoinPurse(character),
            acquisition.amount,
            acquisition.denomination,
          );
          if (result.status !== "insufficient") {
            tx.update(charactersTable)
              .set(result.nextPurse)
              .where(eq(charactersTable.character_id, values.character_id))
              .run();
            deducted = true;
          }
        }
      }

      insertItemLedgerInTx(tx, created, {
        event_type:
          acquisition.kind === "bought" ? "item_bought" : "item_acquired",
        quantity_delta: created.quantity,
        copper_delta:
          acquisition.kind === "bought" && deducted ? -costCp : null,
        note: trimmedOrNull(acquisition.note),
        message: formatLedgerAcquisition(
          created.name,
          created.quantity,
          acquisition,
          costCp,
          deducted,
        ),
      });
    } else {
      insertItemLedgerInTx(tx, created, {
        event_type: "item_acquired",
        quantity_delta: created.quantity,
        message: `Added ${formatItemQty(created.name, created.quantity)}`,
      });
    }

    return created;
  });

export const updateItemDetails = async (
  db: AppDatabase,
  itemId: number,
  details: ItemDetails,
  tagIds?: readonly number[],
): Promise<void> => {
  db.transaction((tx) => {
    const item = requireActiveItemInTx(tx, itemId);

    const trimmedDescription =
      details.description === null ? null : details.description.trim();
    const description =
      trimmedDescription !== null && trimmedDescription.length === 0
        ? null
        : trimmedDescription;

    tx.update(itemsTable)
      .set({ ...details, description })
      .where(and(eq(itemsTable.item_id, itemId), isNull(itemsTable.deleted_at)))
      .run();
    if (tagIds !== undefined) {
      setItemTagsInTransaction(tx, itemId, tagIds);
    }

    const delta = details.quantity - item.quantity;
    if (delta !== 0) {
      insertItemLedgerInTx(tx, item, {
        event_type: "item_adjusted",
        quantity_delta: delta,
        message: `Adjusted ${details.name.trim()} (${delta > 0 ? `+${delta}` : String(delta)})`,
      });
    }
  });
};

export const deleteItemRow = async (
  db: AppDatabase,
  itemId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    const item = requireActiveItemInTx(tx, itemId);

    tx.update(itemsTable)
      .set({ deleted_at: new Date() })
      .where(eq(itemsTable.item_id, itemId))
      .run();

    insertItemLedgerInTx(tx, item, {
      event_type: "item_deleted",
      quantity_delta: -item.quantity,
      message: `Deleted ${formatItemQty(item.name, item.quantity)}`,
    });
  });
};

export const restoreDeletedItem = async (
  db: AppDatabase,
  itemId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    const item = tx
      .select()
      .from(itemsTable)
      .where(
        and(eq(itemsTable.item_id, itemId), isNotNull(itemsTable.deleted_at)),
      )
      .get();
    if (item === undefined) {
      throw new Error("Item not found");
    }

    requireActiveCharacterInTx(tx, item.character_id);

    const storage = findActiveContainerInTx(
      tx,
      item.storage_location_id,
      item.character_id,
    );
    const targetStorageId =
      storage !== undefined
        ? storage.storage_location_id
        : findOrCreateCarryingStorageInTransaction(tx, item.character_id)
            .storage_location_id;

    tx.update(itemsTable)
      .set({ deleted_at: null, storage_location_id: targetStorageId })
      .where(eq(itemsTable.item_id, itemId))
      .run();

    insertItemLedgerInTx(tx, item, {
      event_type: "item_restored",
      storage_location_id: targetStorageId,
      quantity_delta: item.quantity,
      message: `Restored ${formatItemQty(item.name, item.quantity)}`,
    });
  });
};

export const useOneFromItem = async (
  db: AppDatabase,
  itemId: number,
): Promise<void> => {
  db.transaction((tx) => {
    const item = loadItemByIdInTransaction(tx, itemId);
    if (item === undefined) {
      return;
    }
    if (item.quantity <= 1) {
      tx.update(itemsTable)
        .set({ deleted_at: new Date() })
        .where(eq(itemsTable.item_id, itemId))
        .run();
    } else {
      tx.update(itemsTable)
        .set({ quantity: item.quantity - 1 })
        .where(eq(itemsTable.item_id, itemId))
        .run();
    }

    if (tryCoalesceItemUseInTx(tx, item)) {
      return;
    }

    insertItemLedgerInTx(tx, item, {
      event_type: "item_used",
      quantity_delta: -1,
      message: `Used ${item.name}`,
    });
  });
};

const formatLedgerRemoval = (
  name: string,
  quantity: number,
  removal: ItemRemoval,
  priceCp: number,
  credited: boolean,
): string => {
  const qtyLabel = `${name} x${quantity}`;
  const noteSuffix = formatNoteSuffix(removal.note);

  if (removal.kind === "dropped") {
    return `Dropped ${qtyLabel}${noteSuffix}`;
  }
  if (priceCp <= 0) {
    return `Sold ${qtyLabel}${noteSuffix}`;
  }

  const pricePart = formatCopperInDenomination(priceCp, removal.denomination);
  return credited
    ? `Sold ${qtyLabel} for ${pricePart}${noteSuffix}`
    : `Sold ${qtyLabel} (${pricePart}, not added to purse${noteSuffix})`;
};

const creditCharacterPurseInTransaction = (
  tx: RepositoryTransaction,
  characterId: number,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): boolean => {
  if (amountToCopper(amount, denomination) <= 0) {
    return false;
  }

  const character = findActiveCharacterInTx(tx, characterId);
  if (character === undefined) {
    return false;
  }

  const nextPurse = creditPurse(toCoinPurse(character), amount, denomination);
  tx.update(charactersTable)
    .set(nextPurse)
    .where(eq(charactersTable.character_id, characterId))
    .run();
  return true;
};

export const removeItemsFromStack = async (
  db: AppDatabase,
  itemId: number,
  removal: ItemRemoval,
): Promise<{ removedAll: boolean }> =>
  db.transaction((tx) => {
    const item = requireActiveItemInTx(tx, itemId);
    if (removal.quantity > item.quantity) {
      throw new Error("Removal quantity exceeds stack size");
    }

    const removedAll = removal.quantity === item.quantity;
    tx.update(itemsTable)
      .set(
        removedAll
          ? { deleted_at: new Date() }
          : { quantity: item.quantity - removal.quantity },
      )
      .where(eq(itemsTable.item_id, itemId))
      .run();

    const priceCp =
      removal.kind === "sold"
        ? amountToCopper(removal.amount, removal.denomination)
        : 0;

    const credited =
      removal.kind === "sold" && removal.addToPurse && priceCp > 0
        ? creditCharacterPurseInTransaction(
            tx,
            item.character_id,
            removal.amount,
            removal.denomination,
          )
        : false;

    insertItemLedgerInTx(tx, item, {
      event_type: removal.kind === "sold" ? "item_sold" : "item_dropped",
      quantity_delta: -removal.quantity,
      copper_delta: removal.kind === "sold" && credited ? priceCp : null,
      note: trimmedOrNull(removal.note),
      message: formatLedgerRemoval(
        item.name,
        removal.quantity,
        removal,
        priceCp,
        credited,
      ),
    });

    return { removedAll };
  });

export const splitItemStack = async (
  db: AppDatabase,
  itemId: number,
  amount: PositiveInt,
  destinationStorageId: number,
): Promise<void> => {
  db.transaction((tx) => {
    const item = requireActiveItemInTx(tx, itemId);
    if (amount >= item.quantity) {
      throw new Error("Split amount must be less than the stack quantity");
    }
    const destination = requireDestinationContainerInTx(
      tx,
      destinationStorageId,
      item.character_id,
    );
    if (destination.storage_location_id === item.storage_location_id) {
      throw new Error("Destination container is the current container");
    }
    const splitItem = tx
      .insert(itemsTable)
      .values({
        storage_location_id: destinationStorageId,
        character_id: item.character_id,
        name: item.name,
        description: item.description,
        weight: item.weight,
        rarity: item.rarity,
        properties: item.properties,
        quantity: amount,
        value: item.value,
        value_currency: item.value_currency,
      })
      .returning()
      .get();
    const existingTagIds = tx
      .select({ tag_id: itemTagsTable.tag_id })
      .from(itemTagsTable)
      .where(eq(itemTagsTable.item_id, itemId))
      .all()
      .map((row) => row.tag_id);
    if (existingTagIds.length > 0) {
      setItemTagsInTransaction(tx, splitItem.item_id, existingTagIds);
    }
    tx.update(itemsTable)
      .set({ quantity: item.quantity - amount })
      .where(eq(itemsTable.item_id, itemId))
      .run();
  });
};

export const moveItemToContainer = async (
  db: AppDatabase,
  itemId: number,
  destinationStorageId: number,
): Promise<void> => {
  db.transaction((tx) => {
    const item = requireActiveItemInTx(tx, itemId);
    const destination = requireDestinationContainerInTx(
      tx,
      destinationStorageId,
      item.character_id,
    );
    if (destination.storage_location_id === item.storage_location_id) {
      return;
    }
    tx.update(itemsTable)
      .set({ storage_location_id: destinationStorageId })
      .where(eq(itemsTable.item_id, itemId))
      .run();
  });
};

export const transferItemToCharacter = async (
  db: AppDatabase,
  itemId: number,
  targetCharacterId: number,
): Promise<void> => {
  db.transaction((tx) => {
    const item = requireActiveItemInTx(tx, itemId);
    if (item.character_id === targetCharacterId) {
      return;
    }
    const sourceCharacter = findActiveCharacterInTx(tx, item.character_id);
    const targetCharacter = findActiveCharacterInTx(tx, targetCharacterId);
    if (sourceCharacter === undefined || targetCharacter === undefined) {
      throw new Error("Character not found");
    }
    const onPerson = findOrCreateCarryingStorageInTransaction(
      tx,
      targetCharacterId,
    );
    tx.update(itemsTable)
      .set({
        character_id: targetCharacterId,
        storage_location_id: onPerson.storage_location_id,
      })
      .where(eq(itemsTable.item_id, itemId))
      .run();
    remapItemTagsInTransaction(tx, itemId, targetCharacterId);
    insertItemLedgerInTx(tx, item, {
      message: `Transferred ${item.name} x${item.quantity} to ${targetCharacter.name}`,
      event_type: "item_transferred_out",
      quantity_delta: -item.quantity,
    });
    insertItemLedgerInTx(tx, item, {
      message: `Received ${item.name} x${item.quantity} from ${sourceCharacter.name}`,
      character_id: targetCharacterId,
      storage_location_id: onPerson.storage_location_id,
      event_type: "item_transferred_in",
      quantity_delta: item.quantity,
    });
  });
};
