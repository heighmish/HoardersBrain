import type { Item } from "@/db/schema";
import { itemsTable } from "@/db/schema";
import { toQueryState } from "@/hooks/queryState";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useItem = (itemId: number): QueryState<Item> => {
  const query = useWatchedQuery<Item | undefined>({
    tables: ["items"],
    queryFn: (db) =>
      db.query.itemsTable.findFirst({
        where: and(
          eq(itemsTable.item_id, itemId),
          isNull(itemsTable.deleted_at),
        ),
      }),
    initialData: undefined,
    deps: [itemId],
  });

  return toQueryState<Item>(query, (row) => row.item_id === itemId);
};
