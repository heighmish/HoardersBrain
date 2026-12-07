import type { AppDatabase } from "@/db/DatabaseProvider";
import {
  currencyBalancesTable,
  CurrencyDefinition,
  currencyDefinitionsTable,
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
import { NonNegativeInt, NonNegativeNumber } from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import {
  formatNoteSuffix,
  insertLedgerEntryInTx,
  ledgerValueDelta,
} from "./ledger";
import type { RepositoryTransaction } from "./txHelpers";
import { requireActiveCharacterInTx } from "./txHelpers";

interface CharacterWallet {
  definitions: CurrencyDefinition[];
  system: CurrencySystem;
  purse: CoinPurse;
}

export const writeBalanceInTx = (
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

/** Active definitions, largest value first. */
export const loadActiveDefinitionsInTx = (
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
