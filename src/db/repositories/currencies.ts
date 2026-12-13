import { DEFAULT_CURRENCY_DEFINITIONS } from "@/constants/currencies";
import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  CurrencyDefinition,
  currencyDefinitionsTable,
  itemsTable,
  ledgerTable,
} from "@/db/schema";
import {
  CurrencyFormInput,
  CurrencyValidationError,
  CurrencyWritePlan,
  planCurrencyDeletion,
  planCurrencyWrite,
} from "@/utils/currencyDefinitions";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { insertLedgerEntryInTx, ledgerValueDelta } from "./ledger";
import {
  loadActiveDefinitionsInTx,
  loadWalletInTx,
  writeBalanceInTx,
} from "./purse";
import { requireActiveCharacterInTx } from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

export class CurrencyValidationErrorException extends Error {
  readonly error: CurrencyValidationError;

  constructor(error: CurrencyValidationError) {
    super(`Currency validation failed: ${error.code}`);
    this.name = "CurrencyValidationErrorException";
    this.error = error;
  }
}

const unwrapPlan = <Plan>(
  result:
    { ok: true; plan: Plan } | { ok: false; error: CurrencyValidationError },
): Plan => {
  if (!result.ok) {
    throw new CurrencyValidationErrorException(result.error);
  }
  return result.plan;
};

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
    writeBalanceInTx(tx, characterId, created.currency_id, 0);
  }
};

const updateDefinitionInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  currencyId: number,
  set: Partial<typeof currencyDefinitionsTable.$inferInsert>,
): void => {
  tx.update(currencyDefinitionsTable)
    .set(set)
    .where(
      and(
        eq(currencyDefinitionsTable.character_id, characterId),
        eq(currencyDefinitionsTable.currency_id, currencyId),
      ),
    )
    .run();
};

const rescaleDefinitionsAndExistingLedgerInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  plan: CurrencyWritePlan,
): void => {
  if (plan.factor <= 1) {
    return;
  }
  for (const [currencyId, unitValue] of plan.unitValues) {
    updateDefinitionInTx(tx, characterId, currencyId, {
      unit_value: unitValue,
    });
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

const requireDefinition = (
  definitions: readonly CurrencyDefinition[],
  currencyId: number,
): CurrencyDefinition => {
  const definition = definitions.find(
    (candidate) => candidate.currency_id === currencyId,
  );
  if (definition === undefined) {
    throw new CurrencyValidationErrorException({ code: "not_found" });
  }
  return definition;
};

export const addCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyFormInput,
): Promise<number> =>
  db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const definitions = loadActiveDefinitionsInTx(tx, characterId);
    const plan = unwrapPlan(planCurrencyWrite(definitions, null, input));

    rescaleDefinitionsAndExistingLedgerInTx(tx, characterId, plan);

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
    const target = requireDefinition(definitions, currencyId);
    if (target.is_primary) {
      return;
    }

    clearPrimaryInTx(tx, characterId);
    updateDefinitionInTx(tx, characterId, currencyId, { is_primary: true });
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
    const wallet = loadWalletInTx(tx, characterId);
    const target = requireDefinition(wallet.definitions, currencyId);

    const plan = unwrapPlan(
      planCurrencyWrite(wallet.definitions, currencyId, input),
    );

    rescaleDefinitionsAndExistingLedgerInTx(tx, characterId, plan);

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

    updateDefinitionInTx(tx, characterId, currencyId, {
      name: plan.name,
      abbreviation: plan.abbreviation,
      unit_value: plan.targetUnitValue,
      is_primary: input.isPrimary,
    });

    const oldUnitValueScaled = target.unit_value * plan.factor;
    if (plan.targetUnitValue !== oldUnitValueScaled) {
      const held = wallet.purse[target.abbreviation] ?? 0;
      const rawDelta = target.is_exchangeable
        ? held * (plan.targetUnitValue - oldUnitValueScaled)
        : 0;
      const reference = wallet.definitions.find(
        (definition) =>
          definition.currency_id === input.rate.referenceCurrencyId,
      );
      const rateLabel =
        reference === undefined
          ? null
          : input.rate.direction === "each"
            ? `1 ${plan.abbreviation} = ${input.rate.count} ${reference.abbreviation}`
            : `${input.rate.count} ${plan.abbreviation} = 1 ${reference.abbreviation}`;
      insertLedgerEntryInTx(tx, {
        character_id: characterId,
        kind: "currency",
        event_type: "currency_adjusted",
        value_delta: ledgerValueDelta(rawDelta),
        note: null,
        message:
          rateLabel === null
            ? `Revalued ${plan.name}`
            : `Revalued ${plan.name} (${rateLabel})`,
      });
    }
  });
};

export const deleteCurrency = async (
  db: AppDatabase,
  characterId: number,
  currencyId: number,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const wallet = loadWalletInTx(tx, characterId);

    const plan = unwrapPlan(
      planCurrencyDeletion(wallet.definitions, wallet.purse, currencyId),
    );

    const target = requireDefinition(wallet.definitions, currencyId);
    const primary = wallet.definitions.find(
      (definition) => definition.is_primary,
    );
    if (primary === undefined) {
      throw new CurrencyValidationErrorException({ code: "not_found" });
    }

    const amount = wallet.purse[target.abbreviation] ?? 0;
    for (const [id, nextAmount] of plan.nextBalances) {
      writeBalanceInTx(tx, characterId, id, nextAmount);
    }
    writeBalanceInTx(tx, characterId, currencyId, 0);

    if (amount > 0) {
      insertLedgerEntryInTx(tx, {
        character_id: characterId,
        kind: "currency",
        event_type: "currency_adjusted",
        value_delta: ledgerValueDelta(-plan.lostUnits),
        note: null,
        message: `Removed ${target.name} (${amount} ${target.abbreviation})`,
      });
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

    updateDefinitionInTx(tx, characterId, currencyId, {
      deleted_at: new Date(),
    });
  });
};
