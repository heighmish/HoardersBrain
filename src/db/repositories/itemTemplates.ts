import type { Rarity } from "@/constants/databaseTypes";
import type { AppDatabase } from "@/db/DatabaseProvider";
import { ItemTemplate, itemTemplatesTable, itemsTable } from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  normalizeTemplateTagNames,
  preserveUnavailableTemplateTags,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { eq, sql } from "drizzle-orm";
import { insertLedgerEntryInTransaction } from "./ledger";
import { loadActiveTagsInTx, setItemTagsInTransaction } from "./tags";
import {
  requireActiveCharacterInTx,
  requireDestinationContainerInTx,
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

export type SaveItemTemplateOptions = {
  templateId?: number;
  upsert?: boolean;
  /** Tag names the saving character can see; on update, existing tags outside this set are kept. */
  availableTagNames?: readonly string[];
  /** On update, keep the existing weight (the saving character doesn't track weight). */
  keepExistingWeight?: boolean;
};

export const hasItemTemplates = (db: AppDatabase): boolean =>
  db
    .select({ id: itemTemplatesTable.template_id })
    .from(itemTemplatesTable)
    .limit(1)
    .get() !== undefined;

/** Creates, updates by id, or upserts by name; rejects a name collision with another template. */
export const saveItemTemplateInTx = (
  tx: RepositoryTransaction,
  input: ItemTemplateInput,
  options?: SaveItemTemplateOptions,
): ItemTemplate => {
  const name = input.name.trim();
  if (name.length === 0) {
    throw new Error("Template name cannot be empty");
  }
  const values = {
    name,
    description: trimmedOrNull(input.description),
    weight: input.weight,
    rarity: input.rarity,
    value: input.value,
    value_currency: input.value === null ? null : input.value_currency,
    default_tags: normalizeTemplateTagNames(input.default_tags),
  };
  const collision = tx
    .select({ template_id: itemTemplatesTable.template_id })
    .from(itemTemplatesTable)
    .where(sql`lower(${itemTemplatesTable.name}) = ${name.toLowerCase()}`)
    .get();
  const targetId =
    options?.templateId ??
    (options?.upsert ? collision?.template_id : undefined);
  if (collision !== undefined && collision.template_id !== targetId) {
    throw new Error("A template with that name already exists");
  }
  if (targetId !== undefined) {
    const existing = tx
      .select()
      .from(itemTemplatesTable)
      .where(eq(itemTemplatesTable.template_id, targetId))
      .get();
    if (existing === undefined) {
      throw new Error("Template not found");
    }
    const preservedTags =
      options?.availableTagNames === undefined
        ? []
        : preserveUnavailableTemplateTags(
            existing.default_tags,
            options.availableTagNames,
          );
    const updated = tx
      .update(itemTemplatesTable)
      .set({
        ...values,
        weight: options?.keepExistingWeight ? existing.weight : values.weight,
        default_tags: normalizeTemplateTagNames([
          ...preservedTags,
          ...values.default_tags,
        ]),
        updated_at: new Date(),
      })
      .where(eq(itemTemplatesTable.template_id, targetId))
      .returning()
      .get();
    if (updated === undefined) {
      throw new Error("Template not found");
    }
    return updated;
  }
  return tx
    .insert(itemTemplatesTable)
    .values({ ...values, updated_at: new Date() })
    .returning()
    .get();
};

export const saveItemTemplate = async (
  db: AppDatabase,
  input: ItemTemplateInput,
  options?: SaveItemTemplateOptions,
): Promise<ItemTemplate> =>
  db.transaction((tx) => saveItemTemplateInTx(tx, input, options));

export const deleteItemTemplate = async (
  db: AppDatabase,
  templateId: number,
): Promise<void> => {
  db.delete(itemTemplatesTable)
    .where(eq(itemTemplatesTable.template_id, templateId))
    .run();
};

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
      const template = tx
        .select()
        .from(itemTemplatesTable)
        .where(eq(itemTemplatesTable.template_id, entry.templateId))
        .get();
      if (template === undefined) {
        throw new Error("Template not found");
      }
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
          weight: character.weight_tracking ? template.weight : 0,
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
      insertLedgerEntryInTransaction(tx, {
        character_id: params.characterId,
        kind: "item",
        event_type: "item_acquired",
        item_id: created.item_id,
        storage_location_id: created.storage_location_id,
        quantity_delta: entry.quantity,
        message: `Added ${entry.quantity > 1 ? `${created.name} x${entry.quantity}` : created.name}`,
      });
    }
  });
