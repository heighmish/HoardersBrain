import type { AttributeDefinition, Item, Tag } from "@/db/schema";
import {
  getItemAttributeValue,
  itemHasActiveAttribute,
} from "@/utils/attributes";

export type TagFilterToken = "usable" | number | `attr:${number}`;

interface InventoryFilterCriteria {
  query: string;
  tagFilters: readonly TagFilterToken[];
}

const USABLE_TAG_TOKEN = "usable";
const ATTR_TOKEN_PREFIX = "attr:";
// Same minimum as "common": 3-letter "usa" would match every usable item.
const MIN_USABLE_QUERY_LENGTH = 4;

export const parseAttributeFilterToken = (
  token: TagFilterToken,
): number | null => {
  if (typeof token !== "string" || !token.startsWith(ATTR_TOKEN_PREFIX)) {
    return null;
  }
  const id = Number(token.slice(ATTR_TOKEN_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
};

const isItemUsable = (itemTags: readonly Tag[]): boolean =>
  itemTags.some((tag) => tag.is_usable);

// "Usable" is a synthetic boolean flag (tag.is_usable), not a tag name.
const matchesUsableKeyword = (
  normalizedQuery: string,
  itemTags: readonly Tag[],
): boolean =>
  normalizedQuery.length >= MIN_USABLE_QUERY_LENGTH &&
  USABLE_TAG_TOKEN.startsWith(normalizedQuery) &&
  isItemUsable(itemTags);

export const itemMatchesFilter = (
  item: Pick<Item, "name" | "description" | "rarity" | "properties">,
  itemTags: readonly Tag[],
  tagById: ReadonlyMap<number, Tag>,
  criteria: InventoryFilterCriteria,
  allAttributes: readonly AttributeDefinition[] = [],
): boolean => {
  // AND semantics: every selected tag or attribute token must match the item.
  const matchesTagToken = (token: TagFilterToken): boolean => {
    if (token === USABLE_TAG_TOKEN) {
      return isItemUsable(itemTags);
    }
    if (typeof token === "string") {
      const attributeId = parseAttributeFilterToken(token);
      if (attributeId === null) {
        return false;
      }
      const definition = allAttributes.find(
        (attribute) => attribute.attribute_id === attributeId,
      );
      return (
        definition !== undefined &&
        itemHasActiveAttribute(item.properties, definition)
      );
    }
    return itemTags.some(
      (tag) => tag.tag_id === token || tag.parent_tag_id === token,
    );
  };
  if (!criteria.tagFilters.every(matchesTagToken)) {
    return false;
  }

  const normalizedQuery = criteria.query.trim().toLowerCase();
  if (normalizedQuery.length === 0) {
    return true;
  }

  if (item.name.toLowerCase().includes(normalizedQuery)) {
    return true;
  }
  const normalizedRarity = item.rarity.toLowerCase();
  const rarityMatch =
    normalizedRarity === "common"
      ? normalizedQuery.length >= 4 &&
        normalizedRarity.startsWith(normalizedQuery)
      : normalizedQuery.length >= 3 &&
        normalizedRarity.includes(normalizedQuery);
  if (rarityMatch) {
    return true;
  }
  if (matchesUsableKeyword(normalizedQuery, itemTags)) {
    return true;
  }
  if (item.description?.toLowerCase().includes(normalizedQuery)) {
    return true;
  }
  const tagMatch = itemTags.some((tag) => {
    if (tag.name.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    if (tag.parent_tag_id !== null) {
      const parent = tagById.get(tag.parent_tag_id);
      if (parent?.name.toLowerCase().includes(normalizedQuery)) {
        return true;
      }
    }
    return false;
  });
  if (tagMatch) {
    return true;
  }

  if (allAttributes.length === 0 || item.properties == null) {
    return false;
  }

  return allAttributes.some((definition) => {
    const value = getItemAttributeValue(item.properties, definition);
    if (value === null) {
      return false;
    }
    if (definition.name.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
    if (
      typeof value === "string" &&
      value.toLowerCase().includes(normalizedQuery)
    ) {
      return true;
    }
    if (
      typeof value === "number" &&
      String(value).toLowerCase().includes(normalizedQuery)
    ) {
      return true;
    }
    return false;
  });
};
