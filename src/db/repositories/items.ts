import type { AppDatabase } from "@/db/DatabaseProvider";
import { Item, itemsTable } from "@/db/schema";
import { findOrCreateCarryingStorageInTx } from "./containers";
import { saveItemTemplateInTx } from "./itemTemplates";
import {
  formatItemQty,
  formatNoteSuffix,
  insertItemLedgerInTx,
  ledgerValueDelta,
  tryCoalesceItemUseInTx,
} from "./ledger";
import { loadWalletInTx, movePurseInTx } from "./purse";
import {
  loadCharacterRaritiesInTx,
  remapItemRarityInTx,
  requireCharacterRarityInTx,
} from "./rarities";
import {
  loadActiveTagsInTx,
  loadItemTagIdsInTx,
  remapItemTagsInTx,
  setItemTagsInTx,
} from "./tags";
import {
  findActiveCharacterInTx,
  findActiveContainerInTx,
  requireActiveCharacterInTx,
  requireDestinationContainerInTx,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";
import {
  amountToBase,
  CoinDenomination,
  CurrencySystem,
  formatBaseInDenomination,
} from "@/utils/currency";
import { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { and, eq, isNotNull, isNull } from "drizzle-orm";

type ItemDetails = Pick<
  Item,
  "name" | "description" | "rarity_id" | "value_currency" | "properties"
> & {
  weight: NonNegativeNumber;
  quantity: PositiveInt;
  value: NonNegativeNumber | null;
};

type ItemCreateInput = Omit<
  typeof itemsTable.$inferInsert,
  "item_id" | "deleted_at" | "weight" | "quantity" | "value"
> & {
  weight: NonNegativeNumber;
  quantity: PositiveInt;
  value: NonNegativeNumber | null;
};

const loadItemByIdInTx = (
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
  const item = loadItemByIdInTx(tx, itemId);
  if (item === undefined) {
    throw new Error("Item not found");
  }
  return item;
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
    // One lookup serves both the template weight flag and the buy guard.
    const character = findActiveCharacterInTx(tx, values.character_id);
    const rarity = requireCharacterRarityInTx(
      tx,
      values.character_id,
      values.rarity_id ?? null,
    );

    const created = tx.insert(itemsTable).values(values).returning().get();
    if (tagIds !== undefined && tagIds.length > 0) {
      setItemTagsInTx(tx, created.item_id, tagIds);
    }
    if (options?.saveToLibrary === true) {
      const activeTags = loadActiveTagsInTx(tx, values.character_id);
      const activeRarities = loadCharacterRaritiesInTx(tx, values.character_id);
      const selectedTagIds = new Set(tagIds ?? []);
      saveItemTemplateInTx(
        tx,
        {
          name: values.name,
          description: values.description ?? null,
          weight: values.weight,
          rarity: rarity?.name ?? null,
          value: values.value,
          value_currency: values.value_currency ?? null,
          default_tags: activeTags
            .filter((tag) => selectedTagIds.has(tag.tag_id))
            .map((tag) => tag.name),
        },
        {
          upsert: true,
          availableTagNames: activeTags.map((tag) => tag.name),
          availableRarityNames: activeRarities.map((tier) => tier.name),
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
      let deducted = false;
      if (
        acquisition.kind === "bought" &&
        acquisition.deductFromPurse &&
        costBase > 0 &&
        character !== undefined
      ) {
        const moved = movePurseInTx(
          tx,
          values.character_id,
          wallet,
          "debit",
          acquisition.amount,
          acquisition.denomination,
        );
        // Only exchangeable coins move the ledger; 0 means no delta to show.
        if (moved.status === "ok") {
          deducted = true;
          valueDelta = ledgerValueDelta(moved.valueDelta);
        }
      }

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
    requireCharacterRarityInTx(tx, item.character_id, details.rarity_id);

    const description = trimmedOrNull(details.description);

    tx.update(itemsTable)
      .set({ ...details, description })
      .where(and(eq(itemsTable.item_id, itemId), isNull(itemsTable.deleted_at)))
      .run();
    if (tagIds !== undefined) {
      setItemTagsInTx(tx, itemId, tagIds);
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
        : findOrCreateCarryingStorageInTx(tx, item.character_id)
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
    const item = loadItemByIdInTx(tx, itemId);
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

    let pricePart: string | null = null;
    let creditedValue: number | null = null;
    if (removal.kind === "sold") {
      // Loaded once for both the price label and the purse credit.
      const wallet = loadWalletInTx(tx, item.character_id);
      const priceBase = amountToBase(
        wallet.system,
        removal.amount,
        removal.denomination,
      );
      if (priceBase > 0) {
        pricePart = formatBaseInDenomination(
          wallet.system,
          priceBase,
          removal.denomination,
        );
        if (
          removal.addToPurse &&
          findActiveCharacterInTx(tx, item.character_id) !== undefined
        ) {
          const moved = movePurseInTx(
            tx,
            item.character_id,
            wallet,
            "credit",
            removal.amount,
            removal.denomination,
          );
          if (moved.status === "ok") {
            creditedValue = moved.valueDelta;
          }
        }
      }
    }

    insertItemLedgerInTx(tx, item, {
      event_type: removal.kind === "sold" ? "item_sold" : "item_dropped",
      quantity_delta: -removal.quantity,
      value_delta: ledgerValueDelta(creditedValue),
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
        rarity_id: item.rarity_id,
        properties: item.properties,
        quantity: amount,
        value: item.value,
        value_currency: item.value_currency,
      })
      .returning()
      .get();
    const existingTagIds = loadItemTagIdsInTx(tx, itemId);
    if (existingTagIds.length > 0) {
      setItemTagsInTx(tx, splitItem.item_id, existingTagIds);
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
    const onPerson = findOrCreateCarryingStorageInTx(tx, targetCharacterId);
    const targetRarityId = remapItemRarityInTx(
      tx,
      item.rarity_id,
      targetCharacterId,
    );
    tx.update(itemsTable)
      .set({
        character_id: targetCharacterId,
        storage_location_id: onPerson.storage_location_id,
        rarity_id: targetRarityId,
      })
      .where(eq(itemsTable.item_id, itemId))
      .run();
    remapItemTagsInTx(tx, itemId, targetCharacterId);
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
