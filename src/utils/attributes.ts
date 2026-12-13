import type { AttributeDefinition, AttributeValueType } from "@/db/schema";

export type AttributeValue = boolean | number | string;

export type ItemAttributeValues = Readonly<Record<string, AttributeValue>>;

export const ATTRIBUTE_VALUE_TYPE_OPTIONS: readonly {
  value: AttributeValueType;
  label: string;
}[] = [
  { value: "boolean", label: "Yes / No" },
  { value: "number", label: "Number" },
  { value: "text", label: "Text" },
];

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const parseItemProperties = (
  raw: unknown,
): Record<string, AttributeValue> => {
  let candidate: unknown = raw;
  if (typeof candidate === "string") {
    try {
      candidate = JSON.parse(candidate);
    } catch {
      return {};
    }
  }
  if (!isPlainObject(candidate)) {
    return {};
  }

  const parsed: Record<string, AttributeValue> = {};
  for (const [key, value] of Object.entries(candidate)) {
    if (typeof value === "boolean" || typeof value === "string") {
      parsed[key] = value;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      parsed[key] = value === 0 ? 0 : value;
    }
  }
  return parsed;
};

export const getItemAttributeValue = (
  rawProperties: unknown,
  definition: Pick<AttributeDefinition, "attribute_id" | "value_type">,
): AttributeValue | null => {
  const parsed = parseItemProperties(rawProperties);
  const value = parsed[String(definition.attribute_id)];

  switch (definition.value_type) {
    case "boolean":
      return value === true ? true : null;
    case "number":
      return typeof value === "number" && Number.isFinite(value)
        ? value === 0
          ? 0
          : value
        : null;
    case "text": {
      if (typeof value !== "string") {
        return null;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
  }
};

export const buildItemPropertiesPayload = (
  draftValues: Readonly<Record<number, AttributeValue | null>>,
  definitions: readonly AttributeDefinition[],
  existingRaw?: unknown,
): Record<string, AttributeValue> | null => {
  const result = parseItemProperties(existingRaw);

  for (const definition of definitions) {
    const key = String(definition.attribute_id);
    delete result[key];

    const draft = draftValues[definition.attribute_id];
    switch (definition.value_type) {
      case "boolean":
        if (draft === true) {
          result[key] = true;
        }
        break;
      case "number":
        if (typeof draft === "number" && Number.isFinite(draft)) {
          result[key] = draft === 0 ? 0 : draft;
        }
        break;
      case "text":
        if (typeof draft === "string") {
          const trimmed = draft.trim();
          if (trimmed.length > 0) {
            result[key] = trimmed;
          }
        }
        break;
    }
  }

  return Object.keys(result).length === 0 ? null : result;
};

export const itemHasActiveAttribute = (
  rawProperties: unknown,
  definition: Pick<AttributeDefinition, "attribute_id" | "value_type">,
): boolean => getItemAttributeValue(rawProperties, definition) !== null;

export const formatAttributesSummary = (
  rawProperties: unknown,
  definitions: readonly AttributeDefinition[],
): string => {
  const active: { definition: AttributeDefinition; value: AttributeValue }[] =
    [];

  for (const definition of definitions) {
    const value = getItemAttributeValue(rawProperties, definition);
    if (value !== null) {
      active.push({ definition, value });
    }
  }

  if (active.length === 0) {
    return "Add";
  }

  const first = active[0];
  if (active.length === 1 && first !== undefined) {
    return first.definition.value_type === "boolean"
      ? first.definition.name
      : `${first.definition.name}: ${first.value}`;
  }

  return `${active.length} set`;
};

export const itemPropertiesEqual = (a: unknown, b: unknown): boolean => {
  const parsedA = parseItemProperties(a);
  const parsedB = parseItemProperties(b);
  const keysA = Object.keys(parsedA);
  const keysB = Object.keys(parsedB);

  if (keysA.length !== keysB.length) {
    return false;
  }

  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(parsedB, key) &&
      parsedA[key] === parsedB[key],
  );
};
