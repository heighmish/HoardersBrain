import { DEFAULT_CURRENCY_DEFINITIONS } from "@/constants/currencies";
import {
  formatDecimal,
  gcd,
  NonNegativeInt,
  NonNegativeNumber,
  parseNonNegative,
  parseNonNegativeInt,
  toNonNegative,
} from "@/utils/numbers";

/**
 * Coin math runs on integer "base units". A definition's `unit_value` is how
 * many of the character's smallest coin one of this coin is worth; the
 * exchangeable definitions share a GCD, and one base unit is that GCD. For the
 * default set the GCD is 1, so one base unit is 1 cp. `*Base` names denote integer
 * base-unit amounts.
 *
 * Persisted ledger amounts (`value_delta`) are stored in smallest-coin units
 * (unit_value = 1) so history keeps its meaning when definitions change.
 */

/** A currency definition's abbreviation, unique per character among active definitions. */
export type CoinDenomination = string;

interface CurrencyDefinitionLike {
  name: string;
  abbreviation: string;
  unit_value: number;
  sort_order: number;
  is_primary: boolean;
  is_exchangeable: boolean;
}

/** Coin count per denomination abbreviation; a missing key reads as 0. */
export type CoinPurse = Readonly<Record<CoinDenomination, number>>;

interface Denomination {
  abbreviation: CoinDenomination;
  unitValue: number;
  unitBase: number;
}

export interface CurrencySystem {
  /** Active definitions, largest value first. */
  readonly definitions: readonly CurrencyDefinitionLike[];
  /** Exchangeable denominations, largest value first, for change-making. */
  readonly byValueDesc: readonly Denomination[];
  /** Exchangeable denominations keyed by lower-cased abbreviation. */
  readonly byAbbreviation: ReadonlyMap<string, Denomination>;
  /** GCD of the exchangeable unit values; one base unit is this many smallest coins. */
  readonly baseUnit: number;
  /** Coin that totals and ledger deltas are shown in. */
  readonly primaryDenomination: CoinDenomination;
}

/** Fallback denomination for new drafts; derived from data once definitions load. */
const DEFAULT_DENOMINATION: CoinDenomination = "gp";

const normalizeUnitValue = (definition: CurrencyDefinitionLike): number =>
  Math.max(1, Math.round(definition.unit_value));

export const buildCurrencySystem = (
  definitions: readonly CurrencyDefinitionLike[],
): CurrencySystem => {
  // Largest value first; ties keep the legacy sort_order and then input order.
  const ordered = [...definitions].sort(
    (a, b) => b.unit_value - a.unit_value || a.sort_order - b.sort_order,
  );
  // Only exchangeable coins convert into one another, so only they participate
  // in base-unit math and change-making.
  const exchangeable = ordered.filter((definition) => definition.is_exchangeable);
  const baseUnit =
    exchangeable.length > 0
      ? exchangeable.map(normalizeUnitValue).reduce(gcd)
      : 1;

  const denominations: Denomination[] = exchangeable.map((definition) => {
    const unitValue = normalizeUnitValue(definition);
    return {
      abbreviation: definition.abbreviation,
      unitValue,
      unitBase: unitValue / baseUnit,
    };
  });
  const byValueDesc = [...denominations].sort(
    (a, b) => b.unitValue - a.unitValue,
  );
  const byAbbreviation = new Map<string, Denomination>();
  for (const denomination of denominations) {
    byAbbreviation.set(denomination.abbreviation.toLowerCase(), denomination);
  }

  return {
    definitions: ordered,
    byValueDesc,
    byAbbreviation,
    baseUnit,
    primaryDenomination:
      ordered.find((definition) => definition.is_primary)?.abbreviation ??
      exchangeable[0]?.abbreviation ??
      ordered[0]?.abbreviation ??
      DEFAULT_DENOMINATION,
  };
};

const DEFAULT_CURRENCY_SYSTEM = buildCurrencySystem(
  DEFAULT_CURRENCY_DEFINITIONS,
);

/** Every definition, exchangeable or not; used for balance/coin handling. */
const findDefinition = (
  system: CurrencySystem,
  denomination: CoinDenomination | null,
): CurrencyDefinitionLike | undefined =>
  denomination === null
    ? undefined
    : system.definitions.find(
        (definition) =>
          definition.abbreviation.toLowerCase() === denomination.toLowerCase(),
      );

/** True when the character has an active definition for `denomination`. */
export const hasDenomination = (
  system: CurrencySystem,
  denomination: CoinDenomination,
): boolean => findDefinition(system, denomination) !== undefined;

/** Exchangeable definitions only; non-exchangeable coins never convert. */
const findDenomination = (
  system: CurrencySystem,
  denomination: CoinDenomination | null,
): Denomination | undefined =>
  denomination === null
    ? undefined
    : system.byAbbreviation.get(denomination.toLowerCase());

const unitBaseOf = (
  system: CurrencySystem,
  denomination: CoinDenomination,
): number => {
  const found = findDenomination(system, denomination);
  if (found !== undefined) {
    return found.unitBase;
  }
  const definition = findDefinition(system, denomination);
  return definition === undefined
    ? 1
    : normalizeUnitValue(definition) / system.baseUnit;
};

const coinCount = (purse: CoinPurse, abbreviation: CoinDenomination): number =>
  purse[abbreviation] ?? 0;

export const purseToBase = (system: CurrencySystem, purse: CoinPurse): number =>
  system.byValueDesc.reduce(
    (sum, d) => sum + coinCount(purse, d.abbreviation) * d.unitBase,
    0,
  );

/** Base units as an amount in the primary coin. */
const baseToPrimary = (system: CurrencySystem, base: number): number =>
  base / unitBaseOf(system, system.primaryDenomination);

export const purseToPrimary = (
  system: CurrencySystem,
  purse: CoinPurse,
): number => baseToPrimary(system, purseToBase(system, purse));

/** Converts base units to ledger units (smallest-coin units). */
export const baseToLedgerCopper = (
  system: CurrencySystem,
  base: number,
): number => Math.round(base * system.baseUnit);

/** Base units for an amount; 0 when the denomination is not exchangeable or defined. */
export const amountToBase = (
  system: CurrencySystem,
  amount: NonNegativeNumber,
  denomination: CoinDenomination | null,
): number => {
  const found = findDenomination(system, denomination);
  return found === undefined ? 0 : Math.round(amount * found.unitBase);
};

interface ItemValueLike {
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

interface PricedItemLike {
  value: number | null;
  value_currency: CoinDenomination | null;
}

interface ResolvedItemPrice {
  value: NonNegativeNumber | null;
  value_currency: CoinDenomination | null;
}

const findSharedExchangeableDenomination = (
  source: CurrencySystem,
  target: CurrencySystem,
): { source: Denomination; target: Denomination } | null => {
  const lookup = (
    abbreviation: CoinDenomination,
  ): { source: Denomination; target: Denomination } | null => {
    const sourceCoin = findDenomination(source, abbreviation);
    const targetCoin = findDenomination(target, abbreviation);
    return sourceCoin === undefined || targetCoin === undefined
      ? null
      : { source: sourceCoin, target: targetCoin };
  };

  const primaryTarget = lookup(target.primaryDenomination);
  if (primaryTarget !== null) {
    return primaryTarget;
  }
  const primarySource = lookup(source.primaryDenomination);
  if (primarySource !== null) {
    return primarySource;
  }
  for (const coin of target.byValueDesc) {
    const shared = lookup(coin.abbreviation);
    if (shared !== null) {
      return shared;
    }
  }
  return null;
};

/**
 * Resolves an item or template price into `targetSystem`: a coin the target
 * already carries keeps its amount, and any other coin converts through one
 * exchangeable coin both sets share. A price in a coin the target cannot
 * convert resolves to null instead of being relabelled into a coin it is not
 * worth. Templates are app-global, so their source defaults to the default set.
 */
export const resolveItemPriceForSystem = (
  price: PricedItemLike,
  targetSystem: CurrencySystem,
  sourceSystem: CurrencySystem = DEFAULT_CURRENCY_SYSTEM,
): ResolvedItemPrice => {
  const unpriced: ResolvedItemPrice = { value: null, value_currency: null };
  if (
    price.value === null ||
    price.value_currency === null ||
    !Number.isFinite(price.value) ||
    price.value < 0
  ) {
    return unpriced;
  }

  const activeDefinition = findDefinition(targetSystem, price.value_currency);
  if (activeDefinition !== undefined) {
    return {
      value: toNonNegative(price.value),
      value_currency: activeDefinition.abbreviation,
    };
  }

  const sourceDenomination = findDenomination(
    sourceSystem,
    price.value_currency,
  );
  const destination =
    findDenomination(targetSystem, targetSystem.primaryDenomination) ??
    targetSystem.byValueDesc[0];
  const shared = findSharedExchangeableDenomination(sourceSystem, targetSystem);
  if (
    sourceDenomination === undefined ||
    destination === undefined ||
    shared === null
  ) {
    return unpriced;
  }

  const raw =
    (price.value * sourceDenomination.unitValue * shared.target.unitValue) /
    (shared.source.unitValue * destination.unitValue);
  const places = Math.max(2, precisionFor(destination.unitValue));
  const rounded = Number(raw.toFixed(places));
  return {
    value: toNonNegative(rounded),
    value_currency: destination.abbreviation,
  };
};

type PurseDeductionResult =
  | { status: "exact"; nextPurse: CoinPurse }
  | { status: "change"; nextPurse: CoinPurse }
  | {
      status: "insufficient";
      /** Total in the primary coin when exchangeable, else the held coin count. */
      available: number;
      denomination: CoinDenomination;
      exchangeable: boolean;
    };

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
  const definition = findDefinition(system, denomination);
  if (definition === undefined || amount <= 0) {
    return { status: "exact", nextPurse: { ...purse } };
  }

  const key = definition.abbreviation;
  const found = findDenomination(system, denomination);

  // Non-exchangeable coins never convert: only whole coins can leave them.
  if (found === undefined) {
    if (Number.isInteger(amount) && coinCount(purse, key) >= amount) {
      return {
        status: "exact",
        nextPurse: { ...purse, [key]: coinCount(purse, key) - amount },
      };
    }
    return {
      status: "insufficient",
      available: coinCount(purse, key),
      denomination: key,
      exchangeable: false,
    };
  }

  const costBase = amountToBase(system, amount, denomination);
  if (costBase <= 0) {
    return { status: "exact", nextPurse: { ...purse } };
  }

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
    return {
      status: "insufficient",
      available: baseToPrimary(system, totalBase),
      denomination: system.primaryDenomination,
      exchangeable: true,
    };
  }
  return { status: "change", nextPurse };
};

export const creditPurse = (
  system: CurrencySystem,
  purse: CoinPurse,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): CoinPurse => {
  const definition = findDefinition(system, denomination);
  if (definition === undefined || amount <= 0) {
    return { ...purse };
  }

  const key = definition.abbreviation;
  const found = findDenomination(system, denomination);

  // Non-exchangeable credits only ever add whole coins; fractions round down.
  if (found === undefined) {
    const whole = Math.floor(amount);
    return whole <= 0
      ? { ...purse }
      : { ...purse, [key]: coinCount(purse, key) + whole };
  }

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

/** Outcome of previewing a spend or receive against the current purse. */
type PursePreview =
  | { status: "empty" }
  | { status: "changed"; nextPurse: CoinPurse }
  | {
      status: "insufficient";
      /** Total in the primary coin when exchangeable, else the held coin count. */
      available: number;
      denomination: CoinDenomination;
      exchangeable: boolean;
    };

export interface PursePreviewResult {
  /** Amount in base units; 0 when blank, invalid, or non-exchangeable. */
  base: number;
  preview: PursePreview;
}

/**
 * Shared spend/receive preview: parses the amount, converts it, and either
 * credits the purse or reports the deduction (including insufficient funds).
 */
export const previewPurseChange = (
  system: CurrencySystem,
  purse: CoinPurse,
  direction: "debit" | "credit",
  amountText: string,
  currency: CoinDenomination,
): PursePreviewResult => {
  const amount = parseNonNegative(amountText);
  const base = amountToBase(system, amount, currency);
  if (base <= 0) {
    return { base, preview: { status: "empty" } };
  }

  if (direction === "credit") {
    return {
      base,
      preview: {
        status: "changed",
        nextPurse: creditPurse(system, purse, amount, currency),
      },
    };
  }

  const deduction = deductFromPurse(system, purse, amount, currency);
  return {
    base,
    preview:
      deduction.status === "insufficient"
        ? { ...deduction }
        : { status: "changed", nextPurse: deduction.nextPurse },
  };
};

/** Parses an edit grid's text draft into non-negative whole coin counts. */
export const parseEditPurseDraft = (
  system: CurrencySystem,
  draft: Record<CoinDenomination, string>,
): Readonly<Record<CoinDenomination, NonNegativeInt>> => {
  const purse: Record<CoinDenomination, NonNegativeInt> = {};
  for (const { abbreviation } of system.definitions) {
    purse[abbreviation] = parseNonNegativeInt(draft[abbreviation] ?? "");
  }
  return purse;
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
// would hide sub-primary amounts like 0.004 pp.
export const formatBaseInDenomination = (
  system: CurrencySystem,
  base: number,
  denomination: CoinDenomination,
): string => {
  const unitBase = unitBaseOf(system, denomination);
  const fixed = (base / unitBase).toFixed(precisionFor(unitBase));
  const trimmed = fixed.includes(".")
    ? fixed.replace(/0+$/, "").replace(/\.$/, "")
    : fixed;
  return `${trimmed} ${denomination}`;
};

/** Base-unit amount in the primary denomination, e.g. "149.15 gp". */
export const formatBaseInPrimary = (
  system: CurrencySystem,
  base: number,
): string =>
  formatBaseInDenomination(system, base, system.primaryDenomination);

// "pp" → "p": two-letter "…p" (piece) abbreviations shorten to their first
// letter unless another coin in the set would read the same ("g" beside "gp").
const shortSymbol = (abbreviation: CoinDenomination): string =>
  abbreviation.length === 2 && abbreviation.endsWith("p")
    ? abbreviation.charAt(0)
    : abbreviation;

const compactSymbolFor = (
  system: CurrencySystem,
): ((abbreviation: CoinDenomination) => string) => {
  const counts = new Map<string, number>();
  for (const { abbreviation } of system.definitions) {
    const key = shortSymbol(abbreviation).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return (abbreviation) => {
    const short = shortSymbol(abbreviation);
    return (counts.get(short.toLowerCase()) ?? 0) > 1 ? abbreviation : short;
  };
};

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
    : `0${unit(system.primaryDenomination)}`;
};

export const formatPurseSummary = (
  system: CurrencySystem,
  purse: CoinPurse,
): string =>
  formatPurseParts(system, purse, (abbreviation) => ` ${abbreviation}`, ", ");

export const formatCompactPurse = (
  system: CurrencySystem,
  purse: CoinPurse,
): string =>
  formatPurseParts(system, purse, compactSymbolFor(system), " · ");

const primaryUnitValue = (system: CurrencySystem): number => {
  const definition = findDefinition(system, system.primaryDenomination);
  return definition === undefined ? 1 : normalizeUnitValue(definition);
};

/**
 * Formats a ledger `value_delta` (smallest-coin units) as a signed breakdown
 * into exchangeable coins worth at most the primary coin, e.g. "-1 sp 5 cp".
 * Falls back to a decimal primary amount when no coin set can express the
 * amount exactly.
 */
export const formatSignedLedgerCopper = (
  system: CurrencySystem,
  ledgerValue: number,
): string => {
  const rounded = Math.round(ledgerValue);
  if (!Number.isFinite(ledgerValue) || rounded === 0) {
    return `0 ${system.primaryDenomination}`;
  }

  const sign = rounded > 0 ? "+" : "-";
  let remaining = Math.abs(rounded);
  const primaryValue = primaryUnitValue(system);
  const parts: string[] = [];
  for (const d of system.byValueDesc) {
    if (d.unitValue > primaryValue) {
      continue;
    }
    const count = Math.floor(remaining / d.unitValue);
    if (count > 0) {
      parts.push(`${count} ${d.abbreviation}`);
      remaining -= count * d.unitValue;
    }
  }
  if (remaining !== 0 || parts.length === 0) {
    return `${sign}${formatDecimal(Math.abs(rounded) / primaryValue)} ${system.primaryDenomination}`;
  }
  return `${sign}${parts.join(" ")}`;
};

export const formatSignedBase = (
  system: CurrencySystem,
  baseDelta: number,
): string =>
  baseDelta === 0 || !Number.isFinite(baseDelta)
    ? `0 ${system.primaryDenomination}`
    : formatSignedLedgerCopper(
        system,
        Math.round(baseDelta) * system.baseUnit,
      );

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
