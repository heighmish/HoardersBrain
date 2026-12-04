import type { AppDatabase } from "@/db/DatabaseProvider";
import type { Rarity } from "@/constants/databaseTypes";
import { ItemTemplate, itemTemplatesTable, itemsTable } from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  normalizeTemplateTagNames,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import { and, eq, sql } from "drizzle-orm";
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

export interface StagedTemplateAdd {
  templateId: number;
  quantity: PositiveInt;
}

/** Creates one item row (copying the template's fields) per staged entry. */
export const addTemplatesToContainer = async (
  db: AppDatabase,
  params: {
    characterId: number;
    storageLocationId: number;
    entries: readonly StagedTemplateAdd[];
  },
): Promise<void> =>
  db.transaction((tx) => {
    if (params.entries.length === 0) {
      return;
    }
    const character = requireActiveCharacterInTx(tx, params.characterId);
    requireDestinationContainerInTx(
      tx,
      params.storageLocationId,
      params.characterId,
    );
    const activeTags = loadActiveTagsInTx(tx, params.characterId);

    for (const entry of params.entries) {
      const template = requireItemTemplateInTx(tx, entry.templateId);
      const effectiveWeight = character.weight_tracking ? template.weight : 0;
      const templateTagIds = resolveTemplateTagIds(
        template.default_tags,
        activeTags,
      );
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
          quantity: entry.quantity,
          value: template.value,
          value_currency: template.value_currency,
        })
        .returning()
        .get();

      if (templateTagIds.length > 0) {
        setItemTagsInTransaction(tx, created.item_id, templateTagIds);
      }

      const label =
        entry.quantity > 1
          ? `${created.name} x${entry.quantity}`
          : created.name;
      insertLedgerEntryInTransaction(tx, {
        character_id: params.characterId,
        kind: "item",
        event_type: "item_acquired",
        item_id: created.item_id,
        storage_location_id: created.storage_location_id,
        quantity_delta: entry.quantity,
        message: `Added ${label}`,
      });
    }
  });
