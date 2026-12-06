import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  Item,
  itemsTable,
  itemTagsTable,
  LedgerEventType,
  storageLocationsTable,
} from "@/db/schema";
import { insertDefaultContainerInTx } from "./containers";
import { loadWalletInTx, writePurseInTx } from "./currencies";
import { saveItemTemplateInTx } from "./itemTemplates";
import {
  formatNoteSuffix,
  insertLedgerEntryInTransaction,
  tryCoalesceItemUseInTx,
} from "./ledger";
import {
  loadActiveTagsInTx,
  remapItemTagsInTransaction,
  setItemTagsInTransaction,
} from "./tags";
import {
  findActiveCharacterInTx,
  findActiveContainerInTx,
  requireActiveCharacterInTx,
  requireDestinationContainerInTx,
  trimmedOrNull,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";
import {
  amountToBase,
  CoinDenomination,
  creditPurse,
  CurrencySystem,
  deductFromPurse,
  formatBaseInDenomination,
} from "@/utils/currency";
import { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import { and, eq, isNotNull, isNull } from "drizzle-orm";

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
  value_delta?: number | null;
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
    value_delta: entry.value_delta,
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
  system: CurrencySystem,
  name: string,
  quantity: number,
  acquisition: ItemAcquisition,
  costBase: number,
  deducted: boolean,
): string => {
  const qtyLabel = `${name} x${quantity}`;
  const noteSuffix = formatNoteSuffix(acquisition.note);

  if (acquisition.kind !== "bought") {
    const label = acquisition.kind === "looted" ? "Looted" : "Found";
    return `${label} ${qtyLabel}${noteSuffix}`;
  }

  const costPart =
    costBase > 0
      ? formatBaseInDenomination(system, costBase, acquisition.denomination)
      : `0 ${system.primaryDenomination}`;
  if (costBase > 0 && !deducted) {
    return `Bought ${qtyLabel} (${costPart}, not deducted${noteSuffix})`;
  }
  return `Bought ${qtyLabel} for ${costPart}${noteSuffix}`;
};

export const createItem = async (
  db: AppDatabase,
  values: ItemCreateInput,
  tagIds?: readonly number[],
  acquisition?: ItemAcquisition,
  options?: { saveToLibrary?: boolean },
): Promise<Item> =>
  db.transaction((tx) => {
    const created = tx.insert(itemsTable).values(values).returning().get();
    if (tagIds !== undefined && tagIds.length > 0) {
      setItemTagsInTransaction(tx, created.item_id, tagIds);
    }
    if (options?.saveToLibrary === true) {
      const activeTags = loadActiveTagsInTx(tx, values.character_id);
      const selectedTagIds = new Set(tagIds ?? []);
      const character = findActiveCharacterInTx(tx, values.character_id);
      saveItemTemplateInTx(
        tx,
        {
          name: values.name,
          description: values.description ?? null,
          weight: values.weight,
          rarity: values.rarity ?? "Common",
          value: values.value,
          value_currency: values.value_currency ?? null,
          default_tags: activeTags
            .filter((tag) => selectedTagIds.has(tag.tag_id))
            .map((tag) => tag.name),
        },
        {
          upsert: true,
          availableTagNames: activeTags.map((tag) => tag.name),
          keepExistingWeight: character?.weight_tracking === false,
        },
      );
    }

    if (acquisition !== undefined) {
      const wallet = loadWalletInTx(tx, values.character_id);
      const costBase =
        acquisition.kind === "bought"
          ? amountToBase(wallet.system, acquisition.amount, acquisition.denomination)
          : 0;
      let valueDelta: number | null = null;
      if (
        acquisition.kind === "bought" &&
        acquisition.deductFromPurse &&
        costBase > 0 &&
        findActiveCharacterInTx(tx, values.character_id) !== undefined
      ) {
        const result = deductFromPurse(
          wallet.system,
          wallet.purse,
          acquisition.amount,
          acquisition.denomination,
        );
        if (result.status !== "insufficient") {
          const change = writePurseInTx(
            tx,
            values.character_id,
            wallet,
            result.nextPurse,
          );
          // Only exchangeable coins move the ledger; 0 means no delta to show.
          valueDelta = change === 0 ? null : change;
        }
      }
      const deducted = valueDelta !== null;

      insertItemLedgerInTx(tx, created, {
        event_type:
          acquisition.kind === "bought" ? "item_bought" : "item_acquired",
        quantity_delta: created.quantity,
        value_delta: valueDelta,
        note: trimmedOrNull(acquisition.note),
        message: formatLedgerAcquisition(
          wallet.system,
          created.name,
          created.quantity,
          acquisition,
          costBase,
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

export const consumeOneFromItem = async (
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
  pricePart: string | null,
  credited: boolean,
): string => {
  const qtyLabel = `${name} x${quantity}`;
  const noteSuffix = formatNoteSuffix(removal.note);

  if (removal.kind === "dropped") {
    return `Dropped ${qtyLabel}${noteSuffix}`;
  }
  if (pricePart === null) {
    return `Sold ${qtyLabel}${noteSuffix}`;
  }

  return credited
    ? `Sold ${qtyLabel} for ${pricePart}${noteSuffix}`
    : `Sold ${qtyLabel} (${pricePart}, not added to purse${noteSuffix})`;
};

/** Credits the purse; returns the ledger value delta, or null when nothing was credited. */
const creditCharacterPurseInTransaction = (
  tx: RepositoryTransaction,
  characterId: number,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): number | null => {
  if (findActiveCharacterInTx(tx, characterId) === undefined) {
    return null;
  }

  const wallet = loadWalletInTx(tx, characterId);
  if (amountToBase(wallet.system, amount, denomination) <= 0) {
    return null;
  }

  const nextPurse = creditPurse(
    wallet.system,
    wallet.purse,
    amount,
    denomination,
  );
  return writePurseInTx(tx, characterId, wallet, nextPurse);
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

    let priceBase = 0;
    let pricePart: string | null = null;
    if (removal.kind === "sold") {
      const { system } = loadWalletInTx(tx, item.character_id);
      priceBase = amountToBase(system, removal.amount, removal.denomination);
      if (priceBase > 0) {
        pricePart = formatBaseInDenomination(
          system,
          priceBase,
          removal.denomination,
        );
      }
    }

    const creditedValue =
      removal.kind === "sold" && removal.addToPurse && priceBase > 0
        ? creditCharacterPurseInTransaction(
            tx,
            item.character_id,
            removal.amount,
            removal.denomination,
          )
        : null;

    insertItemLedgerInTx(tx, item, {
      event_type: removal.kind === "sold" ? "item_sold" : "item_dropped",
      quantity_delta: -removal.quantity,
      // 0 means only non-exchangeable coins moved; store null so no label shows.
      value_delta: creditedValue === 0 ? null : creditedValue,
      note: trimmedOrNull(removal.note),
      message: formatLedgerRemoval(
        item.name,
        removal.quantity,
        removal,
        pricePart,
        creditedValue !== null,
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
