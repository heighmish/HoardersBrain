import { useDatabase } from "@/db/DatabaseProvider";
import { Ledger, ledgerTable } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useCharacterLedger = (
  characterId: number,
): { data: Ledger[]; isReady: boolean; error: Error | undefined } => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.ledgerTable.findMany({
      where: eq(ledgerTable.character_id, characterId),
      orderBy: desc(ledgerTable.ledger_id),
    }),
    [characterId],
  );

  return {
    data: query.data,
    isReady: query.updatedAt !== undefined,
    error: query.error,
  };
};
