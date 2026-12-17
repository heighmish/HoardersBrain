import type { Item, Tag } from "@/db/schema";

export type TagFilterToken = "usable" | number;

interface InventoryFilterCriteria {
  query: string;
  tagFilters: readonly TagFilterToken[];
}

const USABLE_TAG_TOKEN = "usable";
// 3-letter "usa" would match every usable item.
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

// Short queries must match the whole rarity name so "s" or "ra" don't hit every tier.
const MIN_RARITY_SUBSTRING_LENGTH = 3;

const matchesRarityName = (
  normalizedQuery: string,
  rarityName: string | null,
): boolean => {
  if (rarityName === null) {
    return false;
  }
  const normalizedRarity = rarityName.trim().toLowerCase();
  return (
    normalizedQuery === normalizedRarity ||
    (normalizedQuery.length >= MIN_RARITY_SUBSTRING_LENGTH &&
      normalizedRarity.includes(normalizedQuery))
  );
};

export const itemMatchesFilter = (
  item: Pick<Item, "name" | "description">,
  itemTags: readonly Tag[],
  tagById: ReadonlyMap<number, Tag>,
  criteria: InventoryFilterCriteria,
  rarityName: string | null = null,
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
  if (matchesRarityName(normalizedQuery, rarityName)) {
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
