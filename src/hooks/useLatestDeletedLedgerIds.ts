import { useDatabase } from "@/db/DatabaseProvider";
import { ledgerTable } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import { useMemo } from "react";

// Restore pills only belong on the newest ledger row for a still-deleted row,
// and that row may sit outside the loaded page, so the lookup runs globally
// against the ledger table instead of the paginated list.
const toLatestIdMap = (
  rows: readonly { id: number | null; max_id: number }[],
): Map<number, number> => {
  const latest = new Map<number, number>();
  for (const row of rows) {
    if (row.id !== null) {
      latest.set(row.id, row.max_id);
    }
  }
  return latest;
};

const toSortedKey = (ids: readonly number[]): string =>
  [...ids].sort((a, b) => a - b).join(",");

export const useLatestDeletedLedgerIds = (
  characterId: number,
  deletedItemIds: readonly number[],
  deletedContainerIds: readonly number[],
): {
  latestByItemId: Map<number, number>;
  latestByContainerId: Map<number, number>;
  isReady: boolean;
  error: Error | undefined;
} => {
  const db = useDatabase();
  const itemIdsKey = toSortedKey(deletedItemIds);
  const containerIdsKey = toSortedKey(deletedContainerIds);

  const itemQuery = useLiveQuery(
    db
      .select({
        id: ledgerTable.item_id,
        max_id: sql<number>`max(${ledgerTable.ledger_id})`,
      })
      .from(ledgerTable)
      .where(
        deletedItemIds.length > 0
          ? and(
              eq(ledgerTable.character_id, characterId),
              inArray(ledgerTable.item_id, [...deletedItemIds]),
            )
          : sql`0 = 1`,
      )
      .groupBy(ledgerTable.item_id),
    [characterId, itemIdsKey],
  );

  const containerQuery = useLiveQuery(
    db
      .select({
        id: ledgerTable.storage_location_id,
        max_id: sql<number>`max(${ledgerTable.ledger_id})`,
      })
      .from(ledgerTable)
      .where(
        deletedContainerIds.length > 0
          ? and(
              eq(ledgerTable.character_id, characterId),
              eq(ledgerTable.kind, "container"),
              inArray(ledgerTable.storage_location_id, [...deletedContainerIds]),
            )
          : sql`0 = 1`,
      )
      .groupBy(ledgerTable.storage_location_id),
    [characterId, containerIdsKey],
  );

  const latestByItemId = useMemo(
    () => toLatestIdMap(itemQuery.data),
    [itemQuery.data],
  );
  const latestByContainerId = useMemo(
    () => toLatestIdMap(containerQuery.data),
    [containerQuery.data],
  );

  return {
    latestByItemId,
    latestByContainerId,
    isReady:
      itemQuery.updatedAt !== undefined &&
      containerQuery.updatedAt !== undefined,
    error: itemQuery.error ?? containerQuery.error,
  };
};
