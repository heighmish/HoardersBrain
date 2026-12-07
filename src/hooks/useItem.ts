import type { Item } from "@/db/schema";
import { itemsTable } from "@/db/schema";
import type { QueryState } from "@/hooks/queryState";
import { useWatchedRow } from "@/hooks/useWatchedQuery";
import { and, eq, isNull } from "drizzle-orm";

export const useItem = (itemId: number): QueryState<Item> =>
  useWatchedRow<Item>({
    tables: ["items"],
    id: itemId,
    queryFn: (db) =>
      db.query.itemsTable.findFirst({
        where: and(
          eq(itemsTable.item_id, itemId),
          isNull(itemsTable.deleted_at),
        ),
      }),
    idOf: (row) => row.item_id,
  });
