import { type EncumbranceBand, encumbranceBandsTable } from "@/db/schema";
import type { LiveListResult } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { asc, eq } from "drizzle-orm";

const EMPTY_BANDS: EncumbranceBand[] = [];

export const useCharacterEncumbranceBands = (
  characterId: number,
): LiveListResult<EncumbranceBand> => {
  const query = useWatchedQuery<EncumbranceBand[]>({
    tables: ["encumbrance_bands"],
    queryFn: (db) =>
      db.query.encumbranceBandsTable.findMany({
        where: eq(encumbranceBandsTable.character_id, characterId),
        orderBy: [
          asc(encumbranceBandsTable.sort_order),
          asc(encumbranceBandsTable.threshold_ratio),
        ],
      }),
    initialData: EMPTY_BANDS,
    deps: [characterId],
  });

  const fresh =
    query.updatedAt !== undefined &&
    query.data.every((row) => row.character_id === characterId);

  return {
    data: fresh ? query.data : EMPTY_BANDS,
    isReady: fresh,
    error: query.error,
  };
};
