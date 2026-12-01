import { useDatabase } from "@/db/DatabaseProvider";
import { Tag } from "@/db/schema";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { useMemo } from "react";

// The caller already subscribes to `tags` (useCharacterTags); subscribing here
// again would open a second, identical live query on `tagsTable`.
export const useCharacterItemTags = (
  characterTags: readonly Tag[],
): Map<number, Tag[]> => {
  const db = useDatabase();

  const links = useLiveQuery(db.query.itemTagsTable.findMany(), []);

  return useMemo(() => {
    const tagById = new Map<number, Tag>(
      characterTags.map((tag) => [tag.tag_id, tag]),
    );

    const byItem = new Map<number, Tag[]>();
    for (const link of links.data) {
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
  }, [characterTags, links.data]);
};
