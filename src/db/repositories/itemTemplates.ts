import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Rarity } from "@/constants/databaseTypes";
import {
  Item,
  ItemTemplate,
  itemTemplatesTable,
  itemsTable,
  itemTagsTable,
  Tag,
  tagsTable,
} from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  normalizeTemplateTagNames,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { NonNegativeNumber } from "@/utils/numbers";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { insertLedgerEntryInTransaction } from "./ledger";
import { setItemTagsInTransaction } from "./tags";
import { requireDestinationContainerInTx, trimmedOrNull } from "./txHelpers";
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

export type ItemTemplateUpsertResult = {
  template: ItemTemplate;
  action: "created" | "updated";
};

type NormalizedTemplateInput = Omit<ItemTemplateInput, "default_tags"> & {
  default_tags: string[];
};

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

export const upsertItemTemplateInTx = (
  tx: RepositoryTransaction,
  input: ItemTemplateInput,
): ItemTemplateUpsertResult => {
  const values = normalizeTemplateInput(input);

  const existing = tx
    .select()
    .from(itemTemplatesTable)
    .where(lowerNameMatches(values.name))
    .get();

  if (existing !== undefined) {
    const updated = tx
      .update(itemTemplatesTable)
      .set({ ...values, updated_at: new Date() })
      .where(eq(itemTemplatesTable.template_id, existing.template_id))
      .returning()
      .get();
    return { template: updated, action: "updated" };
  }

  const created = tx
    .insert(itemTemplatesTable)
    .values({ ...values, updated_at: new Date() })
    .returning()
    .get();
  return { template: created, action: "created" };
};

export const upsertItemTemplate = async (
  db: AppDatabase,
  input: ItemTemplateInput,
): Promise<ItemTemplateUpsertResult> =>
  db.transaction((tx) => upsertItemTemplateInTx(tx, input));

export const updateItemTemplate = async (
  db: AppDatabase,
  templateId: number,
  input: ItemTemplateInput,
): Promise<ItemTemplate> =>
  db.transaction((tx) => {
    requireItemTemplateInTx(tx, templateId);
    const values = normalizeTemplateInput(input);

    const collision = tx
      .select({ template_id: itemTemplatesTable.template_id })
      .from(itemTemplatesTable)
      .where(
        and(
          lowerNameMatches(values.name),
          sql`${itemTemplatesTable.template_id} != ${templateId}`,
        ),
      )
      .get();
    if (collision !== undefined) {
      throw new Error("A template with that name already exists");
    }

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
): Promise<void> => {
  db.transaction((tx) => {
    tx.delete(itemTemplatesTable)
      .where(eq(itemTemplatesTable.template_id, templateId))
      .run();
  });
};

const activeTagScope = (characterId: number) =>
  and(
    or(eq(tagsTable.character_id, characterId), isNull(tagsTable.character_id)),
    isNull(tagsTable.deleted_at),
  );

const loadActiveTagsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): Tag[] =>
  tx
    .select()
    .from(tagsTable)
    .where(activeTagScope(characterId))
    .orderBy(asc(tagsTable.sort_order), asc(tagsTable.tag_id))
    .all();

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

export const quickAddTemplateToContainer = async (
  db: AppDatabase,
  params: {
    templateId: number;
    characterId: number;
    storageLocationId: number;
    weightTracking: boolean;
  },
): Promise<{ item: Item; stacked: boolean }> =>
  db.transaction((tx) => {
    const template = requireItemTemplateInTx(tx, params.templateId);
    requireDestinationContainerInTx(
      tx,
      params.storageLocationId,
      params.characterId,
    );

    const effectiveWeight = params.weightTracking ? template.weight : 0;
    const activeTags = loadActiveTagsInTx(tx, params.characterId);
    const templateTagIds = resolveTemplateTagIds(
      template.default_tags,
      activeTags,
    );

    const templateName = template.name.toLowerCase();
    const candidates = tx
      .select()
      .from(itemsTable)
      .where(
        and(
          eq(itemsTable.character_id, params.characterId),
          eq(itemsTable.storage_location_id, params.storageLocationId),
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

    let stack: Item | undefined;
    if (candidates.length > 0) {
      for (const candidate of candidates) {
        const candidateTagIds = tx
          .select({ tag_id: itemTagsTable.tag_id })
          .from(itemTagsTable)
          .innerJoin(tagsTable, eq(itemTagsTable.tag_id, tagsTable.tag_id))
          .where(
            and(
              eq(itemTagsTable.item_id, candidate.item_id),
              isNull(tagsTable.deleted_at),
            ),
          )
          .all()
          .map((row) => row.tag_id);

        if (sameTagIdSet(candidateTagIds, templateTagIds)) {
          stack = candidate;
          break;
        }
      }
    }

    if (stack !== undefined) {
      const updated = tx
        .update(itemsTable)
        .set({ quantity: stack.quantity + 1 })
        .where(eq(itemsTable.item_id, stack.item_id))
        .returning()
        .get();
      insertLedgerEntryInTransaction(tx, {
        character_id: params.characterId,
        kind: "item",
        event_type: "item_acquired",
        item_id: updated.item_id,
        storage_location_id: updated.storage_location_id,
        quantity_delta: 1,
        message: `Added ${stack.name}`,
      });
      return { item: updated, stacked: true };
    }

    const created = tx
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

    if (templateTagIds.length > 0) {
      setItemTagsInTransaction(tx, created.item_id, templateTagIds);
    }

    insertLedgerEntryInTransaction(tx, {
      character_id: params.characterId,
      kind: "item",
      event_type: "item_acquired",
      item_id: created.item_id,
      storage_location_id: created.storage_location_id,
      quantity_delta: 1,
      message: `Added ${created.name}`,
    });

    return { item: created, stacked: false };
  });
