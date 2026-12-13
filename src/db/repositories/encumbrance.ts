import { DEFAULT_ENCUMBRANCE_BANDS } from "@/constants/encumbrance";
import { encumbranceBandsTable } from "@/db/schema";
import type {
  EncumbranceBandLike,
  ValidatedEncumbranceBands,
} from "@/utils/encumbrance";
import { eq } from "drizzle-orm";
import type { RepositoryTransaction } from "./txHelpers";

const insertBandsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  bands: readonly EncumbranceBandLike[],
): void => {
  tx.insert(encumbranceBandsTable)
    .values(
      bands.map((band) => ({
        character_id: characterId,
        label: band.label,
        threshold_ratio: band.threshold_ratio,
        tone: band.tone,
      })),
    )
    .run();
};

export const seedDefaultEncumbranceBandsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): void => {
  insertBandsInTx(tx, characterId, DEFAULT_ENCUMBRANCE_BANDS);
};

export const replaceCharacterEncumbranceBandsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  bands: ValidatedEncumbranceBands,
): void => {
  tx.delete(encumbranceBandsTable)
    .where(eq(encumbranceBandsTable.character_id, characterId))
    .run();

  insertBandsInTx(tx, characterId, bands);
};
