import { encumbranceBandsTable } from "@/db/schema";
import {
  DEFAULT_ENCUMBRANCE_BANDS,
  type EncumbranceBandLike,
  validateEncumbranceBands,
} from "@/utils/encumbrance";
import { eq } from "drizzle-orm";
import type { RepositoryTransaction } from "./txHelpers";

export const seedDefaultEncumbranceBandsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): void => {
  tx.insert(encumbranceBandsTable)
    .values(
      DEFAULT_ENCUMBRANCE_BANDS.map((band) => ({
        character_id: characterId,
        label: band.label,
        threshold_ratio: band.threshold_ratio,
        tone: band.tone,
        sort_order: band.sort_order,
      })),
    )
    .run();
};

export const replaceCharacterEncumbranceBandsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  bands: readonly EncumbranceBandLike[],
): void => {
  const result = validateEncumbranceBands(bands);
  if (!result.ok) {
    throw new Error(result.error);
  }

  tx.delete(encumbranceBandsTable)
    .where(eq(encumbranceBandsTable.character_id, characterId))
    .run();

  tx.insert(encumbranceBandsTable)
    .values(
      result.bands.map((band) => ({
        character_id: characterId,
        label: band.label,
        threshold_ratio: band.threshold_ratio,
        tone: band.tone,
        sort_order: band.sort_order,
      })),
    )
    .run();
};
