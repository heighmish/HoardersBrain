import { DEFAULT_CURRENCY_DEFINITIONS } from "@/constants/currencies";
import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  currencyBalancesTable,
  CurrencyDefinition,
  currencyDefinitionsTable,
  itemsTable,
  ledgerTable,
} from "@/db/schema";
import {
  baseToLedgerCopper,
  buildCurrencySystem,
  CoinPurse,
  CurrencySystem,
  purseFromBalances,
  purseToBase,
} from "@/utils/currency";
import {
  CurrencyFormInput,
  CurrencyValidationError,
  CurrencyWritePlan,
  planCurrencyDeletion,
  planCurrencyWrite,
} from "@/utils/currencyDefinitions";
import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { requireActiveCharacterInTx } from "./txHelpers";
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

/** Active definitions, largest value first. */
const loadActiveDefinitionsInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): CurrencyDefinition[] =>
  tx
    .select()
    .from(currencyDefinitionsTable)
    .where(
      and(
        eq(currencyDefinitionsTable.character_id, characterId),
        isNull(currencyDefinitionsTable.deleted_at),
      ),
    )
    .orderBy(
      desc(currencyDefinitionsTable.unit_value),
      asc(currencyDefinitionsTable.currency_id),
    )
    .all();

/** Active definitions (largest value first) and current balances for a character. */
export const loadWalletInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): CharacterWallet => {
  const definitions = loadActiveDefinitionsInTx(tx, characterId);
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

export class CurrencyValidationErrorException extends Error {
  readonly error: CurrencyValidationError;

  constructor(error: CurrencyValidationError) {
    super(`Currency validation failed: ${error.code}`);
    this.name = "CurrencyValidationErrorException";
    this.error = error;
  }
}

const writeBalanceInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  currencyId: number,
  amount: number,
): void => {
  tx.insert(currencyBalancesTable)
    .values({ character_id: characterId, currency_id: currencyId, amount })
    .onConflictDoUpdate({
      target: [
        currencyBalancesTable.character_id,
        currencyBalancesTable.currency_id,
      ],
      set: { amount },
    })
    .run();
};

const applyWritePlanInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  plan: CurrencyWritePlan,
): void => {
  if (plan.factor <= 1) {
    return;
  }
  for (const [currencyId, unitValue] of plan.unitValues) {
    tx.update(currencyDefinitionsTable)
      .set({ unit_value: unitValue })
      .where(
        and(
          eq(currencyDefinitionsTable.character_id, characterId),
          eq(currencyDefinitionsTable.currency_id, currencyId),
        ),
      )
      .run();
  }
  // Ledger amounts are stored in smallest-coin units, so they scale with the
  // coins; every row (including deleted items/containers) keeps its real value.
  tx.update(ledgerTable)
    .set({ value_delta: sql`${ledgerTable.value_delta} * ${plan.factor}` })
    .where(
      and(
        eq(ledgerTable.character_id, characterId),
        isNotNull(ledgerTable.value_delta),
      ),
    )
    .run();
};

// The partial unique index allows one primary, so it must be cleared first.
const clearPrimaryInTx = (
  tx: RepositoryTransaction,
  characterId: number,
): void => {
  tx.update(currencyDefinitionsTable)
    .set({ is_primary: false })
    .where(
      and(
        eq(currencyDefinitionsTable.character_id, characterId),
        eq(currencyDefinitionsTable.is_primary, true),
        isNull(currencyDefinitionsTable.deleted_at),
      ),
    )
    .run();
};

const rewriteItemCurrenciesInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  oldAbbreviation: string,
  newAbbreviation: string,
): void => {
  tx.update(itemsTable)
    .set({ value_currency: newAbbreviation })
    .where(
      and(
        eq(itemsTable.character_id, characterId),
        sql`lower(${itemsTable.value_currency}) = ${oldAbbreviation.toLowerCase()}`,
      ),
    )
    .run();
};

export const addCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyFormInput,
): Promise<number> =>
  db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const definitions = loadActiveDefinitionsInTx(tx, characterId);
    const result = planCurrencyWrite(definitions, null, input);
    if (!result.ok) {
      throw new CurrencyValidationErrorException(result.error);
    }
    const { plan } = result;

    applyWritePlanInTx(tx, characterId, plan);

    const isPrimary = input.isPrimary || definitions.length === 0;
    if (isPrimary) {
      clearPrimaryInTx(tx, characterId);
    }

    const created = tx
      .insert(currencyDefinitionsTable)
      .values({
        character_id: characterId,
        name: plan.name,
        abbreviation: plan.abbreviation,
        unit_value: plan.targetUnitValue,
        is_primary: isPrimary,
        is_exchangeable: true,
        sort_order: 0,
      })
      .returning()
      .get();
    writeBalanceInTx(tx, characterId, created.currency_id, 0);

    return created.currency_id;
  });

export const setPrimaryCurrency = async (
  db: AppDatabase,
  characterId: number,
  currencyId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const definitions = loadActiveDefinitionsInTx(tx, characterId);
    const target = definitions.find(
      (definition) => definition.currency_id === currencyId,
    );
    if (target === undefined) {
      throw new CurrencyValidationErrorException({ code: "not_found" });
    }
    if (target.is_primary) {
      return;
    }

    clearPrimaryInTx(tx, characterId);
    tx.update(currencyDefinitionsTable)
      .set({ is_primary: true })
      .where(
        and(
          eq(currencyDefinitionsTable.character_id, characterId),
          eq(currencyDefinitionsTable.currency_id, currencyId),
        ),
      )
      .run();
  });
};

export const updateCurrency = async (
  db: AppDatabase,
  characterId: number,
  currencyId: number,
  input: CurrencyFormInput,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const definitions = loadActiveDefinitionsInTx(tx, characterId);
    const target = definitions.find(
      (definition) => definition.currency_id === currencyId,
    );
    if (target === undefined) {
      throw new CurrencyValidationErrorException({ code: "not_found" });
    }

    const result = planCurrencyWrite(definitions, currencyId, input);
    if (!result.ok) {
      throw new CurrencyValidationErrorException(result.error);
    }
    const { plan } = result;

    applyWritePlanInTx(tx, characterId, plan);

    if (target.abbreviation !== plan.abbreviation) {
      rewriteItemCurrenciesInTx(
        tx,
        characterId,
        target.abbreviation,
        plan.abbreviation,
      );
    }

    if (input.isPrimary && !target.is_primary) {
      clearPrimaryInTx(tx, characterId);
    }

    tx.update(currencyDefinitionsTable)
      .set({
        name: plan.name,
        abbreviation: plan.abbreviation,
        unit_value: plan.targetUnitValue,
        is_primary: input.isPrimary,
      })
      .where(
        and(
          eq(currencyDefinitionsTable.character_id, characterId),
          eq(currencyDefinitionsTable.currency_id, currencyId),
        ),
      )
      .run();
  });
};

export const deleteCurrency = async (
  db: AppDatabase,
  characterId: number,
  currencyId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const definitions = loadActiveDefinitionsInTx(tx, characterId);
    const balanceRows = tx
      .select()
      .from(currencyBalancesTable)
      .where(eq(currencyBalancesTable.character_id, characterId))
      .all();
    const balances = new Map(
      balanceRows.map((row) => [row.currency_id, row.amount]),
    );

    const result = planCurrencyDeletion(definitions, balances, currencyId);
    if (!result.ok) {
      throw new CurrencyValidationErrorException(result.error);
    }
    const { plan } = result;

    const target = definitions.find(
      (definition) => definition.currency_id === currencyId,
    );
    const primary = definitions.find((definition) => definition.is_primary);
    if (target === undefined || primary === undefined) {
      throw new CurrencyValidationErrorException({ code: "not_found" });
    }

    const amount = balances.get(currencyId) ?? 0;
    for (const [id, nextAmount] of plan.nextBalances) {
      writeBalanceInTx(tx, characterId, id, nextAmount);
    }
    writeBalanceInTx(tx, characterId, currencyId, 0);

    if (amount > 0) {
      tx.insert(ledgerTable)
        .values({
          character_id: characterId,
          kind: "currency",
          event_type: "currency_adjusted",
          value_delta: plan.lostUnits === 0 ? null : -plan.lostUnits,
          note: null,
          message: `Removed ${target.name} (${amount} ${target.abbreviation})`,
        })
        .run();
    }

    tx.update(itemsTable)
      .set({
        // Non-decimal ratios (3 sp = 1 gp) would otherwise store 0.3333333333333333.
        value: sql`ROUND(CAST(${itemsTable.value} AS REAL) * ${target.unit_value} / ${primary.unit_value}, 2)`,
        value_currency: primary.abbreviation,
      })
      .where(
        and(
          eq(itemsTable.character_id, characterId),
          isNotNull(itemsTable.value),
          sql`lower(${itemsTable.value_currency}) = ${target.abbreviation.toLowerCase()}`,
        ),
      )
      .run();

    tx.update(currencyDefinitionsTable)
      .set({ deleted_at: new Date() })
      .where(
        and(
          eq(currencyDefinitionsTable.character_id, characterId),
          eq(currencyDefinitionsTable.currency_id, currencyId),
        ),
      )
      .run();
  });
};
