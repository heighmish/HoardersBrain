import { AppDatabase, useDatabase } from "@/db/DatabaseProvider";
import { Tag, itemTagsTable, itemsTable } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { addDatabaseChangeListener } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";

type ItemTagLink = {
  item_id: number;
  tag_id: number;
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
 * Uses `addDatabaseChangeListener` instead of Drizzle's `useLiveQuery` because
 * the query joins `item_tags` against `items`, and `useLiveQuery` only
 * subscribes to the primary `FROM` table, so item soft-delete/restore would be
 * missed. Both tables are watched explicitly.
 */
export const useCharacterItemTags = (
  characterId: number,
  characterTags: readonly Tag[],
): Map<number, Tag[]> => {
  const db = useDatabase();
  const [loaded, setLoaded] = useState<{
    characterId: number;
    links: ItemTagLink[];
  }>({ characterId, links: [] });
  // Monotonic sequence so a slower refresh can never overwrite a newer one
  // when writes land in quick succession or the character switches.
  const requestSequenceRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    const refresh = (): void => {
      const sequence = requestSequenceRef.current + 1;
      requestSequenceRef.current = sequence;

      void queryItemTagLinks(db, characterId).then(
        (nextLinks) => {
          if (cancelled || sequence !== requestSequenceRef.current) {
            return;
          }
          setLoaded({ characterId, links: nextLinks });
        },
        () => {
          // Keep the last known map: tags are decorative and the caller already
          // surfaces its own error state.
        },
      );
    };

    const subscription = addDatabaseChangeListener(({ tableName }) => {
      if (tableName !== "item_tags" && tableName !== "items") {
        return;
      }
      refresh();
    });

    refresh();

    return () => {
      cancelled = true;
      // Invalidate any in-flight refresh so it cannot update state after unmount.
      requestSequenceRef.current += 1;
      subscription.remove();
    };
  }, [db, characterId]);

  const links = loaded.characterId === characterId ? loaded.links : [];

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
