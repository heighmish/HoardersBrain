import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  AttributeDefinition,
  attributeDefinitionsTable,
  AttributeValueType,
  charactersTable,
} from "@/db/schema";
import {
  AttributeValue,
  getItemAttributeValue,
  ItemAttributeValues,
} from "@/utils/attributes";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { nextSortOrder } from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

const DEFAULT_ATTRIBUTE_NAME = "Attunement";

export class AttributeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttributeValidationError";
  }
}

/** Active attributes visible to a character: its own plus global ones. */
export const activeCharacterAttributesWhere = (characterId: number) =>
  and(
    or(
      eq(attributeDefinitionsTable.character_id, characterId),
      isNull(attributeDefinitionsTable.character_id),
    ),
    isNull(attributeDefinitionsTable.deleted_at),
  );

export const ATTRIBUTE_ORDER_BY = [
  asc(attributeDefinitionsTable.sort_order),
  asc(attributeDefinitionsTable.name),
];

/** Every active attribute across all active characters, plus globals. */
const loadAllActiveAttributesInTx = (
  tx: RepositoryTransaction,
): AttributeDefinition[] =>
  tx
    .select({ definition: attributeDefinitionsTable })
    .from(attributeDefinitionsTable)
    .leftJoin(
      charactersTable,
      eq(attributeDefinitionsTable.character_id, charactersTable.character_id),
    )
    .where(
      and(
        isNull(attributeDefinitionsTable.deleted_at),
        or(
          isNull(attributeDefinitionsTable.character_id),
          isNull(charactersTable.deleted_at),
        ),
      ),
    )
    .all()
    .map((row) => row.definition);

const loadActiveAttributesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): AttributeDefinition[] =>
  tx
    .select()
    .from(attributeDefinitionsTable)
    .where(activeCharacterAttributesWhere(characterId))
    .orderBy(...ATTRIBUTE_ORDER_BY)
    .all();

/**
 * Trims `rawName` and checks it is free in the target scope: a global name
 * must not collide with any active character's attribute, a character-scoped
 * one only with that character's visible attributes.
 */
const assertAttributeNameAvailableInTx = (
  tx: RepositoryTransaction,
  rawName: string,
  scope: {
    isGlobal: boolean;
    characterId: number;
    excludeAttributeId?: number;
  },
): string => {
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    throw new AttributeValidationError("Attribute name cannot be empty");
  }

  const candidates = scope.isGlobal
    ? loadAllActiveAttributesInTx(tx)
    : loadActiveAttributesInTx(tx, scope.characterId);
  const lowerName = trimmed.toLowerCase();
  if (
    candidates.some(
      (attr) =>
        attr.attribute_id !== scope.excludeAttributeId &&
        attr.name.toLowerCase() === lowerName,
    )
  ) {
    throw new AttributeValidationError(
      `An attribute named "${trimmed}" already exists`,
    );
  }
  return trimmed;
};

export const seedDefaultAttributesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): void => {
  const existingGlobal = tx
    .select({ attribute_id: attributeDefinitionsTable.attribute_id })
    .from(attributeDefinitionsTable)
    .where(
      and(
        isNull(attributeDefinitionsTable.character_id),
        isNull(attributeDefinitionsTable.deleted_at),
        sql`lower(${attributeDefinitionsTable.name}) = ${DEFAULT_ATTRIBUTE_NAME.toLowerCase()}`,
      ),
    )
    .get();
  if (existingGlobal !== undefined) {
    return;
  }

  tx.insert(attributeDefinitionsTable)
    .values({
      character_id: characterId,
      name: DEFAULT_ATTRIBUTE_NAME,
      value_type: "boolean",
      sort_order: 0,
    })
    .run();
};

interface CreateAttributeDefinitionInput {
  characterId: number;
  name: string;
  valueType: AttributeValueType;
  isGlobal: boolean;
}

export const createAttributeDefinition = async (
  db: AppDatabase,
  input: CreateAttributeDefinitionInput,
): Promise<AttributeDefinition> =>
  db.transaction((tx) => {
    const name = assertAttributeNameAvailableInTx(tx, input.name, input);

    return tx
      .insert(attributeDefinitionsTable)
      .values({
        character_id: input.isGlobal ? null : input.characterId,
        name,
        value_type: input.valueType,
        sort_order: nextSortOrder(
          loadActiveAttributesInTx(tx, input.characterId),
        ),
      })
      .returning()
      .get();
  });

interface UpdateAttributeDefinitionInput {
  name: string;
  isGlobal: boolean;
  /** The character editing it; becomes the owner when a global is scoped down. */
  characterId: number;
}

export const updateAttributeDefinition = async (
  db: AppDatabase,
  attributeId: number,
  input: UpdateAttributeDefinitionInput,
): Promise<AttributeDefinition> =>
  db.transaction((tx) => {
    const existing = tx
      .select()
      .from(attributeDefinitionsTable)
      .where(
        and(
          eq(attributeDefinitionsTable.attribute_id, attributeId),
          isNull(attributeDefinitionsTable.deleted_at),
        ),
      )
      .get();
    if (existing === undefined) {
      throw new Error("Attribute not found");
    }

    const ownerCharacterId = existing.character_id ?? input.characterId;
    const name = assertAttributeNameAvailableInTx(tx, input.name, {
      isGlobal: input.isGlobal,
      characterId: ownerCharacterId,
      excludeAttributeId: attributeId,
    });

    return tx
      .update(attributeDefinitionsTable)
      .set({
        name,
        character_id: input.isGlobal ? null : ownerCharacterId,
      })
      .where(eq(attributeDefinitionsTable.attribute_id, attributeId))
      .returning()
      .get();
  });

export const softDeleteAttributeDefinition = async (
  db: AppDatabase,
  attributeId: number,
): Promise<void> => {
  await db
    .update(attributeDefinitionsTable)
    .set({ deleted_at: new Date() })
    .where(eq(attributeDefinitionsTable.attribute_id, attributeId));
};

const attributeMatchKey = (
  definition: Pick<AttributeDefinition, "name" | "value_type">,
): string => `${definition.name.toLowerCase()}\0${definition.value_type}`;

/**
 * Rewrites item properties for a transfer: global attributes keep their ids,
 * character-scoped ones move to the target attribute with the same name and
 * type, and values with no match are dropped.
 */
export const remapItemPropertiesInTx = (
  tx: RepositoryTransaction,
  properties: ItemAttributeValues | null,
  sourceCharacterId: number,
  targetCharacterId: number,
): ItemAttributeValues | null => {
  if (properties === null) {
    return null;
  }

  const targetByMatchKey = new Map(
    loadActiveAttributesInTx(tx, targetCharacterId).map((attr) => [
      attributeMatchKey(attr),
      attr.attribute_id,
    ]),
  );

  const remapped: Record<string, AttributeValue> = {};
  for (const source of loadActiveAttributesInTx(tx, sourceCharacterId)) {
    const value = getItemAttributeValue(properties, source);
    const targetId =
      source.character_id === null
        ? source.attribute_id
        : targetByMatchKey.get(attributeMatchKey(source));
    if (value !== null && targetId !== undefined) {
      remapped[String(targetId)] = value;
    }
  }

  return Object.keys(remapped).length === 0 ? null : remapped;
};
