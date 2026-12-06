import type { ItemTag } from "@/db/schema";
import { itemTagsTable } from "@/db/schema";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { eq } from "drizzle-orm";

const EMPTY_LINKS: ItemTag[] = [];

export const useItemTagLinks = (
  itemId: number,
): { tagIds: number[]; isReady: boolean; error: Error | undefined } => {
  const query = useWatchedQuery({
    tables: ["item_tags"],
    queryFn: (db) =>
      db.query.itemTagsTable.findMany({
        where: eq(itemTagsTable.item_id, itemId),
      }),
    initialData: EMPTY_LINKS,
    deps: [itemId],
  });

  return {
    tagIds: query.data.map((link) => link.tag_id),
    isReady: query.updatedAt !== undefined,
    error: query.error,
  };
};
