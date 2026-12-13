import type { AttributeDefinition, AttributeValueType } from "@/db/schema";

export type AttributeValue = boolean | number | string;

/** Stored `items.properties`: attribute id (as a string key) to value. */
export type ItemAttributeValues = Readonly<Record<string, AttributeValue>>;

type AttributeRef = Pick<AttributeDefinition, "attribute_id" | "value_type">;

export const ATTRIBUTE_VALUE_TYPE_LABELS: Record<AttributeValueType, string> = {
  boolean: "Yes / No",
  number: "Number",
  text: "Text",
};

export const ATTRIBUTE_VALUE_TYPE_OPTIONS = (
  Object.keys(ATTRIBUTE_VALUE_TYPE_LABELS) as AttributeValueType[]
).map((value) => ({ value, label: ATTRIBUTE_VALUE_TYPE_LABELS[value] }));

/**
 * The value an attribute of `valueType` holds for `raw`, or `null` when it is
 * unset: booleans only count when `true`, numbers must be finite (`-0` becomes
 * `0`), and text is trimmed and must be non-empty.
 */
export const coerceAttributeValue = (
  valueType: AttributeValueType,
  raw: unknown,
): AttributeValue | null => {
  switch (valueType) {
    case "boolean":
      return raw === true ? true : null;
    case "number":
      return typeof raw === "number" && Number.isFinite(raw)
        ? raw === 0
          ? 0
          : raw
        : null;
    case "text": {
      const trimmed = typeof raw === "string" ? raw.trim() : "";
      return trimmed.length > 0 ? trimmed : null;
    }
  }
};

export const getItemAttributeValue = (
  properties: ItemAttributeValues | null | undefined,
  definition: AttributeRef,
): AttributeValue | null =>
  coerceAttributeValue(
    definition.value_type,
    properties?.[String(definition.attribute_id)],
  );

/**
 * Writes the draft value of every given definition over `existing`, keeping
 * keys for attributes not in `definitions` untouched.
 */
export const buildItemPropertiesPayload = (
  draftValues: Readonly<Record<number, AttributeValue | null>>,
  definitions: readonly AttributeRef[],
  existing?: ItemAttributeValues | null,
): ItemAttributeValues | null => {
  const result: Record<string, AttributeValue> = { ...existing };
  for (const definition of definitions) {
    const key = String(definition.attribute_id);
    delete result[key];
    const value = coerceAttributeValue(
      definition.value_type,
      draftValues[definition.attribute_id],
    );
    if (value !== null) {
      result[key] = value;
    }
  }
  return Object.keys(result).length === 0 ? null : result;
};

export const formatAttributesSummary = (
  active: readonly { definition: AttributeDefinition; value: AttributeValue }[],
): string => {
  const [first] = active;
  if (first === undefined) {
    return "Add";
  }
  if (active.length > 1) {
    return `${active.length} set`;
  }
  return first.definition.value_type === "boolean"
    ? first.definition.name
    : `${first.definition.name}: ${first.value}`;
};

export const itemPropertiesEqual = (
  a: ItemAttributeValues | null | undefined,
  b: ItemAttributeValues | null | undefined,
): boolean => {
  const keysA = Object.keys(a ?? {});
  return (
    keysA.length === Object.keys(b ?? {}).length &&
    keysA.every((key) => a?.[key] === b?.[key])
  );
};
