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
  parseItemProperties,
} from "@/utils/attributes";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import type { RepositoryTransaction } from "./txHelpers";

const DEFAULT_ATTRIBUTE_NAME = "Attunement";

export class AttributeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttributeValidationError";
  }
}

const nextSortOrder = (
  definitions: readonly { sort_order: number }[],
): number =>
  definitions.reduce((max, definition) => Math.max(max, definition.sort_order), -1) +
  1;

const activeAttributeScope = (characterId: number) =>
  and(
    or(
      eq(attributeDefinitionsTable.character_id, characterId),
      isNull(attributeDefinitionsTable.character_id),
    ),
    isNull(attributeDefinitionsTable.deleted_at),
  );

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

const loadActiveAttributesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): AttributeDefinition[] =>
  tx
    .select()
    .from(attributeDefinitionsTable)
    .where(activeAttributeScope(characterId))
    .orderBy(
      asc(attributeDefinitionsTable.sort_order),
      asc(attributeDefinitionsTable.name),
    )
    .all();

interface CreateAttributeDefinitionInput {
  characterId: number;
  name: string;
  valueType: AttributeValueType;
  isGlobal: boolean;
}

export const createAttributeDefinition = async (
  db: AppDatabase,
  input: CreateAttributeDefinitionInput,
): Promise<AttributeDefinition> => {
  const trimmed = input.name.trim();
  if (trimmed.length === 0) {
    throw new AttributeValidationError("Attribute name cannot be empty");
  }

  return db.transaction((tx) => {
    const visible = loadActiveAttributesInTx(tx, input.characterId);
    const candidates = input.isGlobal
      ? loadAllActiveAttributesInTx(tx)
      : visible;
    const lowerName = trimmed.toLowerCase();

    if (candidates.some((attr) => attr.name.toLowerCase() === lowerName)) {
      throw new AttributeValidationError(
        `An attribute named "${trimmed}" already exists`,
      );
    }

    return tx
      .insert(attributeDefinitionsTable)
      .values({
        character_id: input.isGlobal ? null : input.characterId,
        name: trimmed,
        value_type: input.valueType,
        sort_order: nextSortOrder(visible),
      })
      .returning()
      .get();
  });
};

interface UpdateAttributeDefinitionInput {
  name: string;
  isGlobal: boolean;
  characterId?: number;
}

export const updateAttributeDefinition = async (
  db: AppDatabase,
  attributeId: number,
  input: UpdateAttributeDefinitionInput,
): Promise<AttributeDefinition> => {
  const trimmed = input.name.trim();
  if (trimmed.length === 0) {
    throw new AttributeValidationError("Attribute name cannot be empty");
  }

  return db.transaction((tx) => {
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

    const ownerCharacterId = existing.character_id ?? input.characterId ?? null;
    if (!input.isGlobal && ownerCharacterId === null) {
      throw new Error("Character is required for character-scoped attribute");
    }

    const targetCharacterId = input.isGlobal ? null : ownerCharacterId;
    const scopeCandidates = input.isGlobal
      ? loadAllActiveAttributesInTx(tx)
      : loadActiveAttributesInTx(tx, ownerCharacterId!);

    const lowerName = trimmed.toLowerCase();
    const collision = scopeCandidates.some(
      (attr) =>
        attr.attribute_id !== attributeId &&
        attr.name.toLowerCase() === lowerName,
    );
    if (collision) {
      throw new AttributeValidationError(
        `An attribute named "${trimmed}" already exists`,
      );
    }

    return tx
      .update(attributeDefinitionsTable)
      .set({
        name: trimmed,
        character_id: targetCharacterId,
      })
      .where(eq(attributeDefinitionsTable.attribute_id, attributeId))
      .returning()
      .get();
  });
};

export const softDeleteAttributeDefinition = async (
  db: AppDatabase,
  attributeId: number,
): Promise<void> => {
  await db
    .update(attributeDefinitionsTable)
    .set({ deleted_at: new Date() })
    .where(eq(attributeDefinitionsTable.attribute_id, attributeId));
};

export const remapItemPropertiesInTx = (
  tx: RepositoryTransaction,
  rawProperties: unknown,
  sourceCharacterId: number,
  targetCharacterId: number,
): ItemAttributeValues | null => {
  const parsed = parseItemProperties(rawProperties);
  const entries = Object.entries(parsed);
  if (entries.length === 0) {
    return null;
  }

  const sourceAttributes = loadActiveAttributesInTx(tx, sourceCharacterId);
  const targetAttributes = loadActiveAttributesInTx(tx, targetCharacterId);

  const sourceById = new Map(
    sourceAttributes.map((attr) => [attr.attribute_id, attr]),
  );
  const targetByNameAndType = new Map(
    targetAttributes.map((attr) => [
      `${attr.name.toLowerCase()}\0${attr.value_type}`,
      attr,
    ]),
  );

  const remapped: Record<string, AttributeValue> = {};

  for (const [key] of entries) {
    const attributeId = Number(key);
    if (!Number.isInteger(attributeId) || attributeId <= 0) {
      continue;
    }

    const sourceDef = sourceById.get(attributeId);
    if (sourceDef === undefined) {
      continue;
    }

    const validValue = getItemAttributeValue(parsed, sourceDef);
    if (validValue === null) {
      continue;
    }

    if (sourceDef.character_id === null) {
      remapped[key] = validValue;
      continue;
    }

    const targetMatch = targetByNameAndType.get(
      `${sourceDef.name.toLowerCase()}\0${sourceDef.value_type}`,
    );
    if (targetMatch !== undefined) {
      remapped[String(targetMatch.attribute_id)] = validValue;
    }
  }

  return Object.keys(remapped).length === 0 ? null : remapped;
};
