import type { AppDatabase } from "@/db/DatabaseProvider";
import { ItemTemplate, itemTemplatesTable, itemsTable } from "@/db/schema";
import { CoinDenomination } from "@/utils/currency";
import {
  normalizeTemplateTagNames,
  preserveUnavailableTemplateRarity,
  preserveUnavailableTemplateTags,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import {
  indexRaritiesByLowerName,
  resolveTemplateRarity,
} from "@/utils/rarity";
import { trimmedOrNull } from "@/utils/text";
import { eq, sql } from "drizzle-orm";
import { formatItemQty, insertItemLedgerInTx } from "./ledger";
import { loadCharacterRaritiesInTx } from "./rarities";
import { loadActiveTagsInTx, setItemTagsInTx } from "./tags";
import {
  requireActiveCharacterInTx,
  requireDestinationContainerInTx,
} from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

type ItemTemplateInput = {
  name: string;
  description: string | null;
  weight: NonNegativeNumber;
  rarity: string | null;
  value: NonNegativeNumber | null;
  value_currency: CoinDenomination | null;
  default_tags: readonly string[];
};

type SaveItemTemplateOptions = {
  templateId?: number;
  upsert?: boolean;
  /** Tag names the saving character can see; on update, existing tags outside this set are kept. */
  availableTagNames?: readonly string[];
  /** Rarity tier names the saving character has; on update, an unavailable template rarity is kept when unset. */
  availableRarityNames?: readonly string[];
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
    rarity: trimmedOrNull(input.rarity),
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
    const preservedRarity =
      options?.availableRarityNames === undefined
        ? values.rarity
        : preserveUnavailableTemplateRarity(
            existing.rarity,
            values.rarity,
            options.availableRarityNames,
          );
    const updated = tx
      .update(itemTemplatesTable)
      .set({
        ...values,
        rarity: preservedRarity,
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
    const raritiesByLowerName = indexRaritiesByLowerName(
      loadCharacterRaritiesInTx(tx, params.characterId),
    );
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
          rarity_id:
            resolveTemplateRarity(template.rarity, raritiesByLowerName)
              ?.rarity_id ?? null,
          properties: null,
          quantity: entry.quantity,
          value: template.value,
          value_currency: template.value_currency,
        })
        .returning()
        .get();
      if (templateTagIds.length > 0) {
        setItemTagsInTx(tx, created.item_id, templateTagIds);
      }
      insertItemLedgerInTx(tx, created, {
        event_type: "item_acquired",
        quantity_delta: entry.quantity,
        message: `Added ${formatItemQty(created.name, entry.quantity)}`,
      });
    }
  });
