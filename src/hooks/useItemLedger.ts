import { useDatabase } from "@/db/DatabaseProvider";
import { Ledger, ledgerTable } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useItemLedger = (
  itemId: number,
  characterId: number,
): { data: Ledger[]; isReady: boolean; error: Error | undefined } => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.ledgerTable.findMany({
      where: and(
        eq(ledgerTable.item_id, itemId),
        eq(ledgerTable.character_id, characterId),
      ),
      orderBy: [desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id)],
    }),
    [itemId, characterId],
  );

  return {
    data: query.data,
    isReady: query.updatedAt !== undefined,
    error: query.error,
  };
};
