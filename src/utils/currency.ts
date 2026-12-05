import {
  formatDecimal,
  NonNegativeNumber,
  toNonNegative,
} from "@/utils/numbers";

/**
 * Coin math runs on integer "base units". The base unit is the largest amount
 * every definition's value-in-gold is a whole multiple of (a GCD taken in
 * micro-gold), so custom non-base-10 sets stay exact. For the 5e set it is
 * 1 cp. `*Base` names denote integer base-unit amounts.
 *
 * Persisted ledger amounts (`copper_delta`) stay in a fixed unit of 0.01 gp so
 * history never changes meaning when a character's definitions change.
 */

/** A currency definition's abbreviation, unique per character among active definitions. */
export type CoinDenomination = string;

export interface CurrencyDefinitionLike {
  name: string;
  abbreviation: string;
  value_in_gold: number;
  sort_order: number;
}

/** Coin count per denomination abbreviation; a missing key reads as 0. */
export type CoinPurse = Readonly<Record<CoinDenomination, number>>;

interface Denomination {
  abbreviation: CoinDenomination;
  microGold: number;
  unitBase: number;
}

export interface CurrencySystem {
  /** Active definitions in display order. */
  readonly definitions: readonly CurrencyDefinitionLike[];
  /** Largest value first, for change-making and breakdowns. */
  readonly byValueDesc: readonly Denomination[];
  /** Keyed by lower-cased abbreviation. */
  readonly byAbbreviation: ReadonlyMap<string, Denomination>;
  readonly baseMicroGold: number;
  /** Denomination worth exactly 1 gold (value-in-gold's own unit). */
  readonly referenceDenomination: CoinDenomination;
}

/** Fallback denomination for new drafts; slice 2 should derive it from data. */
export const DEFAULT_DENOMINATION: CoinDenomination = "gp";

const MICRO_PER_GOLD = 1_000_000;
const MICRO_PER_LEDGER_COPPER = 10_000;

const gcd = (a: number, b: number): number => {
  let x = a;
  let y = b;
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x;
};

export const buildCurrencySystem = (
  definitions: readonly CurrencyDefinitionLike[],
): CurrencySystem => {
  const ordered = [...definitions].sort((a, b) => a.sort_order - b.sort_order);
  const micro = ordered.map((definition) => ({
    abbreviation: definition.abbreviation,
    microGold: Math.max(
      1,
      Math.round(definition.value_in_gold * MICRO_PER_GOLD),
    ),
  }));
  const baseMicroGold =
    micro.length > 0
      ? micro.map((d) => d.microGold).reduce(gcd)
      : MICRO_PER_LEDGER_COPPER;

  const denominations: Denomination[] = micro.map((d) => ({
    ...d,
    unitBase: d.microGold / baseMicroGold,
  }));
  const byValueDesc = [...denominations].sort(
    (a, b) => b.microGold - a.microGold,
  );
  const byAbbreviation = new Map<string, Denomination>();
  for (const denomination of denominations) {
    byAbbreviation.set(denomination.abbreviation.toLowerCase(), denomination);
  }

  return {
    definitions: ordered,
    byValueDesc,
    byAbbreviation,
    baseMicroGold,
    referenceDenomination:
      denominations.find((d) => d.microGold === MICRO_PER_GOLD)
        ?.abbreviation ?? DEFAULT_DENOMINATION,
  };
};

const findDenomination = (
  system: CurrencySystem,
  denomination: CoinDenomination | null,
): Denomination | undefined =>
  denomination === null
    ? undefined
    : system.byAbbreviation.get(denomination.toLowerCase());

const coinCount = (purse: CoinPurse, abbreviation: CoinDenomination): number =>
  purse[abbreviation] ?? 0;

export const purseToBase = (system: CurrencySystem, purse: CoinPurse): number =>
  system.byValueDesc.reduce(
    (sum, d) => sum + coinCount(purse, d.abbreviation) * d.unitBase,
    0,
  );

export const baseToGold = (system: CurrencySystem, base: number): number =>
  (base * system.baseMicroGold) / MICRO_PER_GOLD;

export const purseToGold = (system: CurrencySystem, purse: CoinPurse): number =>
  baseToGold(system, purseToBase(system, purse));

/** Converts base units to the ledger's fixed 0.01 gp unit. */
export const baseToLedgerCopper = (
  system: CurrencySystem,
  base: number,
): number =>
  Math.round((base * system.baseMicroGold) / MICRO_PER_LEDGER_COPPER);

/** Base units for an amount; 0 when the denomination is not defined. */
export const amountToBase = (
  system: CurrencySystem,
  amount: NonNegativeNumber,
  denomination: CoinDenomination | null,
): number => {
  const found = findDenomination(system, denomination);
  return found === undefined ? 0 : Math.round(amount * found.unitBase);
};

export interface ItemValueLike {
  value: number | null;
  value_currency: CoinDenomination | null;
  quantity: number;
}

/** Base units for one item stack, or 0 when unpriced, empty, or the currency is unknown. */
export const itemStackBase = (
  system: CurrencySystem,
  item: ItemValueLike,
): number => {
  if (
    item.value === null ||
    item.value_currency === null ||
    item.value <= 0 ||
    item.quantity <= 0
  ) {
    return 0;
  }
  return amountToBase(
    system,
    toNonNegative(item.value * item.quantity),
    item.value_currency,
  );
};

export const sumItemBaseValue = (
  system: CurrencySystem,
  items: readonly ItemValueLike[],
): number => items.reduce((sum, item) => sum + itemStackBase(system, item), 0);

export type PurseDeductionResult =
  | { status: "exact"; nextPurse: CoinPurse }
  | { status: "change"; nextPurse: CoinPurse }
  | { status: "insufficient"; availableGold: number };

/**
 * Re-expresses `remainingBase` as coins: the highest denomination is capped at
 * what the purse already holds, everything below is filled greedily. Returns
 * null when the set has no coin small enough to hold the remainder exactly.
 */
const makeChange = (
  system: CurrencySystem,
  purse: CoinPurse,
  remainingBase: number,
): CoinPurse | null => {
  const next: Record<CoinDenomination, number> = {};
  let remaining = remainingBase;
  system.byValueDesc.forEach((d, index) => {
    const fits = Math.floor(remaining / d.unitBase);
    const count =
      index === 0 ? Math.min(coinCount(purse, d.abbreviation), fits) : fits;
    next[d.abbreviation] = count;
    remaining -= count * d.unitBase;
  });
  return remaining === 0 ? next : null;
};

export const deductFromPurse = (
  system: CurrencySystem,
  purse: CoinPurse,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): PurseDeductionResult => {
  const found = findDenomination(system, denomination);
  const costBase = amountToBase(system, amount, denomination);

  if (found === undefined || costBase <= 0) {
    return { status: "exact", nextPurse: { ...purse } };
  }

  const key = found.abbreviation;
  if (Number.isInteger(amount) && coinCount(purse, key) >= amount) {
    return {
      status: "exact",
      nextPurse: { ...purse, [key]: coinCount(purse, key) - amount },
    };
  }

  const totalBase = purseToBase(system, purse);
  const nextPurse =
    totalBase < costBase ? null : makeChange(system, purse, totalBase - costBase);
  if (nextPurse === null) {
    return { status: "insufficient", availableGold: baseToGold(system, totalBase) };
  }
  return { status: "change", nextPurse };
};

export const creditPurse = (
  system: CurrencySystem,
  purse: CoinPurse,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): CoinPurse => {
  const found = findDenomination(system, denomination);
  if (found === undefined || amount <= 0) {
    return { ...purse };
  }

  const key = found.abbreviation;
  if (Number.isInteger(amount)) {
    return { ...purse, [key]: coinCount(purse, key) + amount };
  }

  let remaining = amountToBase(system, amount, key);
  const next: Record<CoinDenomination, number> = { ...purse };
  // Break fractional amounts down into smaller denominations without minting
  // coins higher than the denomination being credited.
  const startIndex = system.byValueDesc.indexOf(found);
  for (const d of system.byValueDesc.slice(startIndex)) {
    const count = Math.floor(remaining / d.unitBase);
    next[d.abbreviation] = coinCount(next, d.abbreviation) + count;
    remaining -= count * d.unitBase;
  }
  return next;
};

export const formatCoinAmount = (
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): string => `${formatDecimal(amount)} ${denomination}`;

/** Decimal places needed to show a single base unit in a coin worth `unitBase`. */
const precisionFor = (unitBase: number): number => {
  let places = 0;
  for (let scale = 1; scale < unitBase && places < 6; scale *= 10) {
    places += 1;
  }
  return places;
};

// Purse deltas are integer base units, so display must divide back by the
// denomination's unit at its exact precision — formatDecimal's two-place cap
// would hide sub-gold amounts like 0.004 pp.
export const formatBaseInDenomination = (
  system: CurrencySystem,
  base: number,
  denomination: CoinDenomination,
): string => {
  const unitBase =
    findDenomination(system, denomination)?.unitBase ??
    MICRO_PER_GOLD / system.baseMicroGold;
  const fixed = (base / unitBase).toFixed(precisionFor(unitBase));
  const trimmed = fixed.includes(".")
    ? fixed.replace(/0+$/, "").replace(/\.$/, "")
    : fixed;
  return `${trimmed} ${denomination}`;
};

/** Gold-anchored amount in the reference denomination, e.g. "149.15 gp". */
export const formatBaseInGold = (system: CurrencySystem, base: number): string =>
  formatBaseInDenomination(system, base, system.referenceDenomination);

// "pp" → "p": two-letter "…p" (piece) abbreviations shorten to their first
// letter; anything else stays whole so custom sets never collide.
const compactSymbol = (abbreviation: CoinDenomination): string =>
  abbreviation.length === 2 && abbreviation.endsWith("p")
    ? abbreviation.charAt(0)
    : abbreviation;

const formatPurseParts = (
  system: CurrencySystem,
  purse: CoinPurse,
  unit: (abbreviation: CoinDenomination) => string,
  separator: string,
): string => {
  const parts = system.definitions.flatMap(({ abbreviation }) => {
    const amount = coinCount(purse, abbreviation);
    return amount > 0 ? [`${amount}${unit(abbreviation)}`] : [];
  });
  return parts.length > 0
    ? parts.join(separator)
    : `0${unit(system.referenceDenomination)}`;
};

export const formatPurseSummary = (
  system: CurrencySystem,
  purse: CoinPurse,
): string =>
  formatPurseParts(system, purse, (abbreviation) => ` ${abbreviation}`, ", ");

export const formatCompactPurse = (
  system: CurrencySystem,
  purse: CoinPurse,
): string => formatPurseParts(system, purse, compactSymbol, " · ");

/** Signed breakdown into denominations worth at most 1 gold, e.g. "-1 sp 5 cp". */
const formatSignedMicroGold = (
  system: CurrencySystem,
  microGold: number,
): string => {
  const sign = microGold > 0 ? "+" : "-";
  let remaining = Math.abs(microGold);
  const parts: string[] = [];
  for (const d of system.byValueDesc) {
    if (d.microGold > MICRO_PER_GOLD) {
      continue;
    }
    const count = Math.floor(remaining / d.microGold);
    if (count > 0) {
      parts.push(`${count} ${d.abbreviation}`);
      remaining -= count * d.microGold;
    }
  }
  if (remaining !== 0 || parts.length === 0) {
    return `${sign}${formatDecimal(Math.abs(microGold) / MICRO_PER_GOLD)} ${system.referenceDenomination}`;
  }
  return `${sign}${parts.join(" ")}`;
};

/** Formats a ledger `copper_delta` (fixed 0.01 gp unit). */
export const formatSignedLedgerCopper = (
  system: CurrencySystem,
  copperDelta: number,
): string => {
  const rounded = Math.round(copperDelta);
  if (!Number.isFinite(copperDelta) || rounded === 0) {
    return `0 ${system.referenceDenomination}`;
  }
  return formatSignedMicroGold(system, rounded * MICRO_PER_LEDGER_COPPER);
};

export const formatSignedBase = (
  system: CurrencySystem,
  baseDelta: number,
): string =>
  baseDelta === 0 || !Number.isFinite(baseDelta)
    ? `0 ${system.referenceDenomination}`
    : formatSignedMicroGold(system, Math.round(baseDelta) * system.baseMicroGold);

/** Joins balance rows onto active definitions; balances of other currencies are ignored. */
export const purseFromBalances = (
  definitions: readonly { currency_id: number; abbreviation: string }[],
  balances: readonly { currency_id: number; amount: number }[],
): CoinPurse => {
  const amountById = new Map(
    balances.map((balance) => [balance.currency_id, balance.amount]),
  );
  const purse: Record<CoinDenomination, number> = {};
  for (const definition of definitions) {
    purse[definition.abbreviation] = amountById.get(definition.currency_id) ?? 0;
  }
  return purse;
};
