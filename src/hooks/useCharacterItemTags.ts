import { AppDatabase } from "@/db/DatabaseProvider";
import { Tag, itemTagsTable, itemsTable } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

type ItemTagLink = {
  item_id: number;
  tag_id: number;
};

type LoadedItemTagLinks = {
  characterId: number;
  links: ItemTagLink[];
};

const EMPTY_LINKS: ItemTagLink[] = [];
const EMPTY_LOADED: LoadedItemTagLinks = {
  characterId: -1,
  links: EMPTY_LINKS,
};

const queryItemTagLinks = (
  db: AppDatabase,
  characterId: number,
): Promise<ItemTagLink[]> =>
  db
    .select({
      item_id: itemTagsTable.item_id,
      tag_id: itemTagsTable.tag_id,
    })
    .from(itemTagsTable)
    .innerJoin(itemsTable, eq(itemsTable.item_id, itemTagsTable.item_id))
    .where(
      and(
        eq(itemsTable.character_id, characterId),
        isNull(itemsTable.deleted_at),
      ),
    );

/**
 * Item -> tags map for a character's active items.
 *
 * Watches `item_tags` and `items` explicitly because the query joins them; a
 * single-table live query would miss item soft-delete/restore.
 */
export const useCharacterItemTags = (
  characterId: number,
  characterTags: readonly Tag[],
): Map<number, Tag[]> => {
  const query = useWatchedQuery<LoadedItemTagLinks>({
    tables: ["item_tags", "items"],
    queryFn: (db) =>
      queryItemTagLinks(db, characterId).then((links) => ({
        characterId,
        links,
      })),
    initialData: EMPTY_LOADED,
    deps: [characterId],
    resetOnDepsChange: true,
  });

  const loaded = query.data;
  const links = loaded.characterId === characterId ? loaded.links : EMPTY_LINKS;

  const tagById = new Map<number, Tag>(
    characterTags.map((tag) => [tag.tag_id, tag]),
  );

  const byItem = new Map<number, Tag[]>();
  for (const link of links) {
    const tag = tagById.get(link.tag_id);
    if (tag === undefined) {
      continue;
    }
    const list = byItem.get(link.item_id) ?? [];
    list.push(tag);
    byItem.set(link.item_id, list);
  }

  for (const list of byItem.values()) {
    list.sort((a, b) => a.sort_order - b.sort_order || a.tag_id - b.tag_id);
  }

  return byItem;
};
