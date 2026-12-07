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
  amountToBase,
  baseToLedgerCopper,
  buildCurrencySystem,
  CoinDenomination,
  CoinPurse,
  creditPurse,
  CurrencySystem,
  deductFromPurse,
  formatBaseInDenomination,
  formatCoinAmount,
  formatPurseSummary,
  formatSignedLedgerCopper,
  hasDenomination,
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
import { NonNegativeInt, NonNegativeNumber } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import {
  formatNoteSuffix,
  insertLedgerEntryInTx,
  ledgerValueDelta,
} from "./ledger";
import { requireActiveCharacterInTx } from "./txHelpers";
import type { RepositoryTransaction } from "./txHelpers";

interface CharacterWallet {
  definitions: CurrencyDefinition[];
  system: CurrencySystem;
  purse: CoinPurse;
}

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
    writeBalanceInTx(tx, characterId, definition.currency_id, amount);
  }

  return baseToLedgerCopper(
    wallet.system,
    purseToBase(wallet.system, nextPurse) -
      purseToBase(wallet.system, wallet.purse),
  );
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

const applyWritePlanInTx = (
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

type PurseMoveResult =
  { status: "insufficient" } | { status: "ok"; valueDelta: number };

/**
 * Moves coins in or out of the purse and writes the changed balances.
 * Guard decisions stay with the caller: a debit that cannot be covered
 * reports `insufficient` instead of throwing.
 */
export const movePurseInTx = (
  tx: RepositoryTransaction,
  characterId: number,
  wallet: CharacterWallet,
  mode: "debit" | "credit",
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): PurseMoveResult => {
  if (mode === "debit") {
    const deducted = deductFromPurse(
      wallet.system,
      wallet.purse,
      amount,
      denomination,
    );
    if (deducted.status === "insufficient") {
      return { status: "insufficient" };
    }
    return {
      status: "ok",
      valueDelta: writePurseInTx(tx, characterId, wallet, deducted.nextPurse),
    };
  }

  return {
    status: "ok",
    valueDelta: writePurseInTx(
      tx,
      characterId,
      wallet,
      creditPurse(wallet.system, wallet.purse, amount, denomination),
    ),
  };
};

interface CurrencyTransactionInput {
  amount: NonNegativeNumber;
  denomination: CoinDenomination;
  note?: string;
}

type CurrencyTransactionMode = "spend" | "receive";

const applyCurrencyTransaction = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
  mode: CurrencyTransactionMode,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const wallet = loadWalletInTx(tx, characterId);
    const { system } = wallet;
    const key = input.denomination.toLowerCase();
    if (!hasDenomination(system, input.denomination) || input.amount <= 0) {
      return;
    }
    const deltaBase = amountToBase(system, input.amount, input.denomination);
    // Exchangeable amounts must round to at least one base unit; a
    // non-exchangeable coin has no base value but can still move as whole coins.
    if (deltaBase <= 0 && system.byAbbreviation.has(key)) {
      return;
    }

    const moved = movePurseInTx(
      tx,
      characterId,
      wallet,
      mode === "spend" ? "debit" : "credit",
      input.amount,
      input.denomination,
    );
    if (moved.status === "insufficient") {
      throw new Error("Insufficient funds");
    }

    const note = trimmedOrNull(input.note);
    const amountLabel =
      deltaBase > 0
        ? formatBaseInDenomination(system, deltaBase, input.denomination)
        : formatCoinAmount(input.amount, input.denomination);
    insertLedgerEntryInTx(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: mode === "spend" ? "currency_spent" : "currency_received",
      value_delta: ledgerValueDelta(moved.valueDelta),
      note,
      message:
        mode === "spend"
          ? `Spent ${amountLabel}${formatNoteSuffix(note)}`
          : `Received ${amountLabel}${formatNoteSuffix(note)}`,
    });
  });
};

export const spendCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
): Promise<void> => {
  await applyCurrencyTransaction(db, characterId, input, "spend");
};

export const receiveCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  input: CurrencyTransactionInput,
): Promise<void> => {
  await applyCurrencyTransaction(db, characterId, input, "receive");
};

/** Sets each active currency's balance to the given count (missing → 0). */
export const updateCharacterCurrency = async (
  db: AppDatabase,
  characterId: number,
  values: Readonly<Record<CoinDenomination, NonNegativeInt>>,
  note?: string,
): Promise<void> => {
  await db.transaction((tx) => {
    requireActiveCharacterInTx(tx, characterId);
    const wallet = loadWalletInTx(tx, characterId);

    const changed = wallet.definitions.some(
      ({ abbreviation }) =>
        (values[abbreviation] ?? 0) !== (wallet.purse[abbreviation] ?? 0),
    );
    if (!changed) {
      return;
    }

    const valueDelta = writePurseInTx(tx, characterId, wallet, values);
    const normalizedNote = trimmedOrNull(note);
    const summary =
      valueDelta !== 0
        ? formatSignedLedgerCopper(wallet.system, valueDelta)
        : formatPurseSummary(wallet.system, values);

    insertLedgerEntryInTx(tx, {
      character_id: characterId,
      kind: "currency",
      event_type: "currency_adjusted",
      value_delta: ledgerValueDelta(valueDelta),
      note: normalizedNote,
      message: `Adjusted purse (${summary})${formatNoteSuffix(normalizedNote)}`,
    });
  });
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
    const definitions = loadActiveDefinitionsInTx(tx, characterId);
    const target = requireDefinition(definitions, currencyId);

    const plan = unwrapPlan(planCurrencyWrite(definitions, currencyId, input));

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

    updateDefinitionInTx(tx, characterId, currencyId, {
      name: plan.name,
      abbreviation: plan.abbreviation,
      unit_value: plan.targetUnitValue,
      is_primary: input.isPrimary,
    });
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
    const balances = new Map(
      wallet.definitions.map((definition) => [
        definition.currency_id,
        wallet.purse[definition.abbreviation] ?? 0,
      ]),
    );

    const plan = unwrapPlan(
      planCurrencyDeletion(wallet.definitions, balances, currencyId),
    );

    const target = requireDefinition(wallet.definitions, currencyId);
    const primary = wallet.definitions.find(
      (definition) => definition.is_primary,
    );
    if (primary === undefined) {
      throw new CurrencyValidationErrorException({ code: "not_found" });
    }

    const amount = balances.get(currencyId) ?? 0;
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
