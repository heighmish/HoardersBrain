import { useDatabase } from "@/db/DatabaseProvider";
import { Ledger, ledgerTable } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useItemLedger = (
  itemId: number,
): { data: Ledger[]; isReady: boolean; error: Error | undefined } => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.ledgerTable.findMany({
      where: eq(ledgerTable.item_id, itemId),
      orderBy: [desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id)],
    }),
    [itemId],
  );

  return {
    data: query.data,
    isReady: query.updatedAt !== undefined,
    error: query.error,
  };
};
