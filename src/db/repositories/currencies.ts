import { DEFAULT_CURRENCY_DEFINITIONS } from "@/constants/currencies";
import {
  currencyBalancesTable,
  CurrencyDefinition,
  currencyDefinitionsTable,
} from "@/db/schema";
import {
  baseToLedgerCopper,
  buildCurrencySystem,
  CoinPurse,
  CurrencySystem,
  purseFromBalances,
  purseToBase,
} from "@/utils/currency";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { RepositoryTransaction } from "./txHelpers";

export interface CharacterWallet {
  definitions: CurrencyDefinition[];
  system: CurrencySystem;
  purse: CoinPurse;
}

/** Seeds the default definitions with zero balances; call inside the character-creating transaction. */
export const seedDefaultCurrenciesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): void => {
  for (const definition of DEFAULT_CURRENCY_DEFINITIONS) {
    const created = tx
      .insert(currencyDefinitionsTable)
      .values({ character_id: characterId, ...definition })
      .returning()
      .get();
    tx.insert(currencyBalancesTable)
      .values({
        character_id: characterId,
        currency_id: created.currency_id,
        amount: 0,
      })
      .run();
  }
};

/** Active definitions (display order) and current balances for a character. */
export const loadWalletInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): CharacterWallet => {
  const definitions = tx
    .select()
    .from(currencyDefinitionsTable)
    .where(
      and(
        eq(currencyDefinitionsTable.character_id, characterId),
        isNull(currencyDefinitionsTable.deleted_at),
      ),
    )
    .orderBy(
      asc(currencyDefinitionsTable.sort_order),
      asc(currencyDefinitionsTable.currency_id),
    )
    .all();
  const balances = tx
    .select()
    .from(currencyBalancesTable)
    .where(eq(currencyBalancesTable.character_id, characterId))
    .all();

  return {
    definitions,
    system: buildCurrencySystem(definitions),
    purse: purseFromBalances(definitions, balances),
  };
};

/**
 * Writes every changed balance and returns the purse change in ledger units
 * (smallest-coin units), so ledger rows always record what actually moved.
 * Only exchangeable coins contribute, so this is 0 when only non-exchangeable
 * coins moved.
 */
export const writePurseInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  wallet: CharacterWallet,
  nextPurse: CoinPurse,
): number => {
  for (const definition of wallet.definitions) {
    const amount = nextPurse[definition.abbreviation] ?? 0;
    if (amount === (wallet.purse[definition.abbreviation] ?? 0)) {
      continue;
    }
    tx.insert(currencyBalancesTable)
      .values({
        character_id: characterId,
        currency_id: definition.currency_id,
        amount,
      })
      .onConflictDoUpdate({
        target: [
          currencyBalancesTable.character_id,
          currencyBalancesTable.currency_id,
        ],
        set: { amount },
      })
      .run();
  }

  return baseToLedgerCopper(
    wallet.system,
    purseToBase(wallet.system, nextPurse) -
      purseToBase(wallet.system, wallet.purse),
  );
};
