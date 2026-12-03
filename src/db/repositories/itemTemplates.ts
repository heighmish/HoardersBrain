import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Rarity } from "@/constants/databaseTypes";
import {
  Item,
  ItemTemplate,
  itemTemplatesTable,
  itemsTable,
  itemTagsTable,
  tagsTable,
} from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  normalizeTemplateTagNames,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { NonNegativeNumber } from "@/utils/numbers";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { insertLedgerEntryInTransaction } from "./ledger";
import { loadActiveTagsInTx, setItemTagsInTransaction } from "./tags";
import {
  requireActiveCharacterInTx,
  requireDestinationContainerInTx,
  trimmedOrNull,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

export type ItemTemplateInput = {
  name: string;
  description: string | null;
  weight: NonNegativeNumber;
  rarity: Rarity;
  value: NonNegativeNumber | null;
  value_currency: CoinDenomination | null;
  default_tags: readonly string[];
};

type NormalizedTemplateInput = Omit<ItemTemplateInput, "default_tags"> & {
  default_tags: string[];
};

export const hasItemTemplates = (db: AppDatabase): boolean =>
  db
    .select({ id: itemTemplatesTable.template_id })
    .from(itemTemplatesTable)
    .limit(1)
    .get() !== undefined;

const normalizeTemplateInput = (
  input: ItemTemplateInput,
): NormalizedTemplateInput => {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new Error("Template name cannot be empty");
  }

  return {
    name,
    description: trimmedOrNull(input.description),
    weight: input.weight,
    rarity: input.rarity,
    value: input.value,
    value_currency: input.value === null ? null : input.value_currency,
    default_tags: normalizeTemplateTagNames(input.default_tags),
  };
};

const lowerNameMatches = (name: string) =>
  sql`lower(${itemTemplatesTable.name}) = ${name.toLowerCase()}`;

const requireItemTemplateInTx = (
  tx: RepositoryTransaction,
  templateId: number,
): ItemTemplate => {
  const template = tx
    .select()
    .from(itemTemplatesTable)
    .where(eq(itemTemplatesTable.template_id, templateId))
    .get();
  if (template === undefined) {
    throw new Error("Template not found");
  }
  return template;
};

const assertUniqueTemplateNameInTx = (
  tx: RepositoryTransaction,
  name: string,
  excludeTemplateId?: number,
): void => {
  const collision = tx
    .select({ template_id: itemTemplatesTable.template_id })
    .from(itemTemplatesTable)
    .where(
      excludeTemplateId === undefined
        ? lowerNameMatches(name)
        : and(
            lowerNameMatches(name),
            sql`${itemTemplatesTable.template_id} != ${excludeTemplateId}`,
          ),
    )
    .get();
  if (collision !== undefined) {
    throw new Error("A template with that name already exists");
  }
};

export const upsertItemTemplateInTx = (
  tx: RepositoryTransaction,
  input: ItemTemplateInput,
): ItemTemplate => {
  const values = normalizeTemplateInput(input);

  const existing = tx
    .select()
    .from(itemTemplatesTable)
    .where(lowerNameMatches(values.name))
    .get();

  if (existing !== undefined) {
    return tx
      .update(itemTemplatesTable)
      .set({ ...values, updated_at: new Date() })
      .where(eq(itemTemplatesTable.template_id, existing.template_id))
      .returning()
      .get();
  }

  return tx
    .insert(itemTemplatesTable)
    .values({ ...values, updated_at: new Date() })
    .returning()
    .get();
};

export const upsertItemTemplate = async (
  db: AppDatabase,
  input: ItemTemplateInput,
): Promise<ItemTemplate> =>
  db.transaction((tx) => upsertItemTemplateInTx(tx, input));

export const createItemTemplate = async (
  db: AppDatabase,
  input: ItemTemplateInput,
): Promise<ItemTemplate> =>
  db.transaction((tx) => {
    const values = normalizeTemplateInput(input);
    assertUniqueTemplateNameInTx(tx, values.name);
    return tx
      .insert(itemTemplatesTable)
      .values({ ...values, updated_at: new Date() })
      .returning()
      .get();
  });

export const updateItemTemplate = async (
  db: AppDatabase,
  templateId: number,
  input: ItemTemplateInput,
): Promise<ItemTemplate> =>
  db.transaction((tx) => {
    requireItemTemplateInTx(tx, templateId);
    const values = normalizeTemplateInput(input);
    assertUniqueTemplateNameInTx(tx, values.name, templateId);

    return tx
      .update(itemTemplatesTable)
      .set({ ...values, updated_at: new Date() })
      .where(eq(itemTemplatesTable.template_id, templateId))
      .returning()
      .get();
  });

export const deleteItemTemplate = async (
  db: AppDatabase,
  templateId: number,
): Promise<void> =>
  db.transaction((tx) => {
    tx.delete(itemTemplatesTable)
      .where(eq(itemTemplatesTable.template_id, templateId))
      .run();
  });

const sameTagIdSet = (
  actual: readonly number[],
  expected: readonly number[],
) => {
  if (actual.length !== expected.length) {
    return false;
  }
  const expectedSet = new Set(expected);
  return actual.every((tagId) => expectedSet.has(tagId));
};

const findStackableItemInTx = (
  tx: RepositoryTransaction,
  template: ItemTemplate,
  characterId: number,
  storageLocationId: number,
  effectiveWeight: number,
  templateTagIds: readonly number[],
): Item | undefined => {
  const templateName = template.name.toLowerCase();
  const candidates = tx
    .select()
    .from(itemsTable)
    .where(
      and(
        eq(itemsTable.character_id, characterId),
        eq(itemsTable.storage_location_id, storageLocationId),
        isNull(itemsTable.deleted_at),
        sql`lower(${itemsTable.name}) = ${templateName}`,
      ),
    )
    .all()
    .filter(
      (item) =>
        item.rarity === template.rarity &&
        item.weight === effectiveWeight &&
        item.description === template.description &&
        item.value === template.value &&
        item.value_currency === template.value_currency,
    );

  if (candidates.length === 0) {
    return undefined;
  }

  const candidateIds = candidates.map((item) => item.item_id);
  const tagRows = tx
    .select({ item_id: itemTagsTable.item_id, tag_id: itemTagsTable.tag_id })
    .from(itemTagsTable)
    .innerJoin(tagsTable, eq(itemTagsTable.tag_id, tagsTable.tag_id))
    .where(
      and(
        inArray(itemTagsTable.item_id, candidateIds),
        isNull(tagsTable.deleted_at),
      ),
    )
    .all();

  const tagIdsByItemId = new Map<number, number[]>();
  for (const row of tagRows) {
    const existing = tagIdsByItemId.get(row.item_id);
    if (existing === undefined) {
      tagIdsByItemId.set(row.item_id, [row.tag_id]);
    } else {
      existing.push(row.tag_id);
    }
  }

  return candidates.find((candidate) =>
    sameTagIdSet(tagIdsByItemId.get(candidate.item_id) ?? [], templateTagIds),
  );
};

export const quickAddTemplateToContainer = async (
  db: AppDatabase,
  params: {
    templateId: number;
    characterId: number;
    storageLocationId: number;
  },
): Promise<{ item: Item; stacked: boolean }> =>
  db.transaction((tx) => {
    const template = requireItemTemplateInTx(tx, params.templateId);
    const character = requireActiveCharacterInTx(tx, params.characterId);
    requireDestinationContainerInTx(
      tx,
      params.storageLocationId,
      params.characterId,
    );

    const effectiveWeight = character.weight_tracking ? template.weight : 0;
    const activeTags = loadActiveTagsInTx(tx, params.characterId);
    const templateTagIds = resolveTemplateTagIds(
      template.default_tags,
      activeTags,
    );

    const stack = findStackableItemInTx(
      tx,
      template,
      params.characterId,
      params.storageLocationId,
      effectiveWeight,
      templateTagIds,
    );
    const stacked = stack !== undefined;

    const item =
      stack !== undefined
        ? tx
            .update(itemsTable)
            .set({ quantity: stack.quantity + 1 })
            .where(eq(itemsTable.item_id, stack.item_id))
            .returning()
            .get()
        : tx
            .insert(itemsTable)
            .values({
              storage_location_id: params.storageLocationId,
              character_id: params.characterId,
              name: template.name,
              description: template.description,
              weight: effectiveWeight,
              rarity: template.rarity,
              properties: null,
              quantity: 1,
              value: template.value,
              value_currency: template.value_currency,
            })
            .returning()
            .get();

    if (!stacked && templateTagIds.length > 0) {
      setItemTagsInTransaction(tx, item.item_id, templateTagIds);
    }

    insertLedgerEntryInTransaction(tx, {
      character_id: params.characterId,
      kind: "item",
      event_type: "item_acquired",
      item_id: item.item_id,
      storage_location_id: item.storage_location_id,
      quantity_delta: 1,
      message: `Added ${item.name}`,
    });

    return { item, stacked };
  });
