import { useDatabase } from "@/db/DatabaseProvider";
import { Ledger, ledgerTable } from "@/db/schema";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const LEDGER_PAGE_SIZE = 20;

export type LedgerSortOrder = "desc" | "asc";

export const useCharacterLedger = (
  characterId: number,
  options?: {
    limit?: number;
    query?: string;
    sortOrder?: LedgerSortOrder;
  },
): {
  data: Ledger[];
  hasMore: boolean;
  isReady: boolean;
  error: Error | undefined;
} => {
  const db = useDatabase();
  const pageLimit = Math.max(1, options?.limit ?? LEDGER_PAGE_SIZE);
  const needle = (options?.query ?? "").trim().toLowerCase();
  const sortOrder = options?.sortOrder ?? "desc";

  // instr avoids LIKE wildcard escaping when the needle contains % or _.
  const where =
    needle.length > 0
      ? and(
          eq(ledgerTable.character_id, characterId),
          or(
            sql`instr(lower(${ledgerTable.message}), ${needle}) > 0`,
            sql`instr(lower(coalesce(${ledgerTable.note}, '')), ${needle}) > 0`,
            sql`instr(lower(${ledgerTable.kind}), ${needle}) > 0`,
          ),
        )
      : eq(ledgerTable.character_id, characterId);

  const query = useLiveQuery(
    db.query.ledgerTable.findMany({
      where,
      orderBy:
        sortOrder === "asc"
          ? [asc(ledgerTable.timestamp), asc(ledgerTable.ledger_id)]
          : [desc(ledgerTable.timestamp), desc(ledgerTable.ledger_id)],
      limit: pageLimit + 1,
    }),
    [characterId, pageLimit, needle, sortOrder],
  );

  return {
    data: query.data.slice(0, pageLimit),
    hasMore: query.data.length > pageLimit,
    isReady: query.updatedAt !== undefined,
    error: query.error,
  };
};
