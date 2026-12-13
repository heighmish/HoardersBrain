import type { AttributeDefinition, Item, Tag } from "@/db/schema";
import { getItemAttributeValue } from "@/utils/attributes";

export type InventoryFilterToken = "usable" | number | `attr:${number}`;

type FilterableItem = Pick<
  Item,
  "name" | "description" | "rarity" | "properties"
>;

/** A filter token resolved against live tags and attributes. */
export interface ResolvedInventoryFilter {
  token: InventoryFilterToken;
  label: string;
  matches: (item: FilterableItem, itemTags: readonly Tag[]) => boolean;
}

const USABLE_TAG_TOKEN = "usable";
const ATTR_TOKEN_PREFIX = "attr:";
// Same minimum as "common": 3-letter "usa" would match every usable item.
const MIN_USABLE_QUERY_LENGTH = 4;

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

/** `null` when the token's tag or attribute is no longer active. */
export const resolveFilterToken = (
  token: InventoryFilterToken,
  tagById: ReadonlyMap<number, Tag>,
  attributeById: ReadonlyMap<number, AttributeDefinition>,
): ResolvedInventoryFilter | null => {
  if (token === USABLE_TAG_TOKEN) {
    return {
      token,
      label: "Usable",
      matches: (_item, itemTags) => isItemUsable(itemTags),
    };
  }
  if (typeof token === "number") {
    const tag = tagById.get(token);
    return tag === undefined
      ? null
      : {
          token,
          label: tag.name,
          matches: (_item, itemTags) =>
            itemTags.some(
              (itemTag) =>
                itemTag.tag_id === token || itemTag.parent_tag_id === token,
            ),
        };
  }
  const attribute = attributeById.get(
    Number(token.slice(ATTR_TOKEN_PREFIX.length)),
  );
  return attribute === undefined
    ? null
    : {
        token,
        label: attribute.name,
        matches: (item) =>
          getItemAttributeValue(item.properties, attribute) !== null,
      };
};

export const itemMatchesFilter = (
  item: FilterableItem,
  itemTags: readonly Tag[],
  tagById: ReadonlyMap<number, Tag>,
  criteria: { query: string; filters: readonly ResolvedInventoryFilter[] },
  allAttributes: readonly AttributeDefinition[],
): boolean => {
  if (!criteria.filters.every((filter) => filter.matches(item, itemTags))) {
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

  return allAttributes.some((definition) => {
    const value = getItemAttributeValue(item.properties, definition);
    return (
      value !== null &&
      (definition.name.toLowerCase().includes(normalizedQuery) ||
        (typeof value !== "boolean" &&
          String(value).toLowerCase().includes(normalizedQuery)))
    );
  });
};
