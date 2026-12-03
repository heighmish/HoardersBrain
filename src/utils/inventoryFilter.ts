import type { Item, Tag } from "@/db/schema";

export type TagFilterToken = "usable" | number;

export interface InventoryFilterCriteria {
  query: string;
  tagFilters: readonly TagFilterToken[];
}

const USABLE_TAG_TOKEN = "usable";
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

export const itemMatchesFilter = (
  item: Pick<Item, "name" | "description" | "rarity">,
  itemTags: readonly Tag[],
  tagById: ReadonlyMap<number, Tag>,
  criteria: InventoryFilterCriteria,
): boolean => {
  // AND semantics: every selected tag token must match the item.
  const matchesTagToken = (token: TagFilterToken): boolean => {
    if (token === USABLE_TAG_TOKEN) {
      return isItemUsable(itemTags);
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
  return itemTags.some((tag) => {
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
};
