/**
 * Pure planning for a character's currency definitions: validation, unit-value
 * rescaling and purse conversion. Repositories apply the returned plans inside
 * a transaction; nothing here touches the database.
 */

import { formatDecimal, gcd } from "@/utils/numbers";

export const MAX_CURRENCIES = 6;
export const MAX_ABBREVIATION_LENGTH = 3;

/** Copy shown when the character's currency definitions fail to load. */
export const CURRENCY_LOAD_ERROR = "Failed to load currency information";

/** Largest allowed ratio between the biggest and smallest active coin. */
const MAX_UNIT_RATIO = 1_000_000;
/** Overflow guard for every resulting unit_value. */
const MAX_UNIT_VALUE = 1e12;

export type RateDirection = "each" | "per";

interface CurrencyRateInput {
  /** `each`: 1 target = count reference. `per`: count target = 1 reference. */
  direction: RateDirection;
  count: number;
  referenceCurrencyId: number | null;
}

export interface CurrencyFormInput {
  name: string;
  abbreviation: string;
  rate: CurrencyRateInput;
  isPrimary: boolean;
}

interface DefinitionRow {
  currency_id: number;
  name: string;
  abbreviation: string;
  unit_value: number;
  is_primary: boolean;
}

export type CurrencyValidationError =
  | { code: "name_required" }
  | { code: "abbreviation_invalid" }
  | { code: "abbreviation_taken" }
  | { code: "count_invalid" }
  | { code: "reference_missing" }
  | { code: "too_many" }
  | { code: "duplicate_value" }
  | { code: "not_whole_multiple"; smallestAbbreviation: string }
  | { code: "ratio_too_large" }
  | { code: "primary_required" }
  | { code: "primary_locked" }
  | { code: "not_found" };

export interface CurrencyWritePlan {
  /** 1 when no rescale is needed. */
  factor: number;
  /** currency_id -> new unit_value for existing coins whose value changes. */
  unitValues: ReadonlyMap<number, number>;
  /** unit_value of the added or edited coin. */
  targetUnitValue: number;
  name: string;
  abbreviation: string;
}

export interface CurrencyDeletionPlan {
  /** currency_id -> new amount for remaining coins that change. */
  nextBalances: ReadonlyMap<number, number>;
  /** Ledger units lost to rounding. */
  lostUnits: number;
  /** lostUnits in deleted coins (may be fractional). */
  lostCoins: number;
  /** currency_id -> coins added to each remaining coin. */
  convertedPurse: ReadonlyMap<number, number>;
}

const sortByValueDesc = <T extends { unit_value: number; currency_id: number }>(
  definitions: readonly T[],
): T[] =>
  [...definitions].sort(
    (a, b) => b.unit_value - a.unit_value || a.currency_id - b.currency_id,
  );

const normalizeAbbreviation = (abbreviation: string): string =>
  abbreviation.trim().toLowerCase();

/** Form copy for a write-plan validation error. */
export const currencyValidationMessage = (
  error: CurrencyValidationError,
): string => {
  switch (error.code) {
    case "name_required":
      return "Name is required";
    case "abbreviation_invalid":
      return "Use 1–3 characters";
    case "abbreviation_taken":
      return "Abbreviation already used";
    case "count_invalid":
      return "Enter a whole number";
    case "reference_missing":
      return "Pick a coin";
    case "too_many":
      return "Up to 6 currencies";
    case "duplicate_value":
      return "Another coin has this value";
    case "not_whole_multiple":
      return `Every coin must be a whole number of ${error.smallestAbbreviation}`;
    case "ratio_too_large":
      return "Value out of range";
    default:
      return "Failed to save currency.";
  }
};

/** Confirmation copy for a planned deletion, one line per consequence. */
export const currencyDeletionMessage = (
  definition: DefinitionRow,
  plan: CurrencyDeletionPlan,
  definitions: readonly DefinitionRow[],
  balance: number,
  affectedItems: number,
): string => {
  const lines: string[] = [];
  const converted = [...plan.convertedPurse].flatMap(([currencyId, amount]) => {
    const coin = definitions.find(
      (candidate) => candidate.currency_id === currencyId,
    );
    return coin === undefined ? [] : [`+${amount} ${coin.abbreviation}`];
  });

  if (balance > 0 && converted.length > 0) {
    lines.push(
      `${balance} ${definition.abbreviation} converts to ${converted.join(", ")}.`,
    );
  }
  if (plan.lostCoins > 0) {
    lines.push(
      `${Math.floor(plan.lostCoins)} ${definition.abbreviation} can't be converted and will be lost.`,
    );
  }
  if (affectedItems > 0) {
    const primary = definitions.find((candidate) => candidate.is_primary);
    if (primary !== undefined) {
      lines.push(
        `${affectedItems} item price${affectedItems === 1 ? "" : "s"} change to ${primary.abbreviation}.`,
      );
    }
  }

  return lines.join("\n");
};

interface PricedItemLike {
  value: number | null;
  value_currency: string | null;
}

/** How many item stacks are priced in `abbreviation` (case-insensitive). */
export const countItemsPricedIn = (
  items: readonly PricedItemLike[],
  abbreviation: string | null,
): number => {
  if (abbreviation === null) {
    return 0;
  }
  const key = abbreviation.toLowerCase();
  return items.filter(
    (item) =>
      item.value !== null &&
      item.value_currency !== null &&
      item.value_currency.toLowerCase() === key,
  ).length;
};

export const planCurrencyWrite = (
  definitions: readonly DefinitionRow[],
  targetId: number | null,
  input: CurrencyFormInput,
):
  | { ok: true; plan: CurrencyWritePlan }
  | { ok: false; error: CurrencyValidationError } => {
  const target =
    targetId === null
      ? undefined
      : definitions.find((definition) => definition.currency_id === targetId);
  if (targetId !== null && target === undefined) {
    return { ok: false, error: { code: "not_found" } };
  }

  const name = input.name.trim();
  if (name.length === 0) {
    return { ok: false, error: { code: "name_required" } };
  }

  const abbreviation = input.abbreviation.trim();
  if (
    abbreviation.length === 0 ||
    abbreviation.length > MAX_ABBREVIATION_LENGTH
  ) {
    return { ok: false, error: { code: "abbreviation_invalid" } };
  }

  const abbreviationKey = normalizeAbbreviation(abbreviation);
  if (
    definitions.some(
      (definition) =>
        definition.currency_id !== targetId &&
        normalizeAbbreviation(definition.abbreviation) === abbreviationKey,
    )
  ) {
    return { ok: false, error: { code: "abbreviation_taken" } };
  }

  if (targetId === null && definitions.length + 1 > MAX_CURRENCIES) {
    return { ok: false, error: { code: "too_many" } };
  }

  const { count } = input.rate;
  if (!Number.isInteger(count) || count <= 0) {
    return { ok: false, error: { code: "count_invalid" } };
  }

  const others = definitions.filter(
    (definition) => definition.currency_id !== targetId,
  );
  const reference = others.find(
    (definition) => definition.currency_id === input.rate.referenceCurrencyId,
  );
  if (others.length > 0 && reference === undefined) {
    return { ok: false, error: { code: "reference_missing" } };
  }

  let factor = 1;
  // A lone coin has no reference to express its rate against: an added first
  // coin keeps unit value 1 and an edited one keeps its value, so ledger
  // amounts recorded in smallest-coin units keep their meaning.
  let targetUnitValue = target?.unit_value ?? 1;
  if (reference !== undefined) {
    if (input.rate.direction === "each") {
      targetUnitValue = reference.unit_value * count;
    } else {
      const quotient = reference.unit_value / count;
      if (Number.isInteger(quotient)) {
        targetUnitValue = quotient;
      } else {
        const divisor = gcd(reference.unit_value, count);
        factor = count / divisor;
        targetUnitValue = reference.unit_value / divisor;
      }
    }
  }

  const unitValues = new Map<number, number>();
  if (factor > 1) {
    for (const definition of others) {
      unitValues.set(definition.currency_id, definition.unit_value * factor);
    }
  }

  const resulting = [
    ...others.map((definition) => ({
      abbreviation: definition.abbreviation,
      unit_value:
        factor > 1 ? definition.unit_value * factor : definition.unit_value,
    })),
    { abbreviation, unit_value: targetUnitValue },
  ];
  const values = resulting.map((entry) => entry.unit_value);

  // Checked first: past the safe-integer range the whole-multiple and
  // duplicate checks below would compare rounded values.
  if (
    values.some(
      (value) => !Number.isSafeInteger(value) || value > MAX_UNIT_VALUE,
    )
  ) {
    return { ok: false, error: { code: "ratio_too_large" } };
  }

  if (new Set(values).size !== values.length) {
    return { ok: false, error: { code: "duplicate_value" } };
  }

  const smallest = Math.min(...values);
  const smallestAbbreviation =
    resulting.find((entry) => entry.unit_value === smallest)?.abbreviation ??
    abbreviation;
  if (values.some((value) => value % smallest !== 0)) {
    return {
      ok: false,
      error: { code: "not_whole_multiple", smallestAbbreviation },
    };
  }

  if (Math.max(...values) / smallest > MAX_UNIT_RATIO) {
    return { ok: false, error: { code: "ratio_too_large" } };
  }

  if (target?.is_primary === true && !input.isPrimary) {
    return { ok: false, error: { code: "primary_required" } };
  }

  return {
    ok: true,
    plan: { factor, unitValues, targetUnitValue, name, abbreviation },
  };
};

/**
 * The planned coin's rate against the primary coin, e.g. "1 ep = 5 sp", or
 * null when it has no exact two-decimal relationship.
 */
export const describePrimaryRate = (
  plan: CurrencyWritePlan,
  primary: DefinitionRow,
): string | null => {
  const plannedPrimary =
    plan.factor > 1
      ? (plan.unitValues.get(primary.currency_id) ??
        primary.unit_value * plan.factor)
      : primary.unit_value;
  const ratio = plan.targetUnitValue / plannedPrimary;
  if (
    plannedPrimary > 0 &&
    Number.isFinite(ratio) &&
    Math.abs(ratio * 100 - Math.round(ratio * 100)) < 1e-9
  ) {
    return `1 ${plan.abbreviation} = ${formatDecimal(ratio)} ${primary.abbreviation}`;
  }
  return null;
};

/** Relative rate for a coin, used to prefill its edit form. */
export const describeCoinRate = (
  definitions: readonly DefinitionRow[],
  currencyId: number,
): (CurrencyRateInput & { referenceAbbreviation: string }) | null => {
  const ordered = sortByValueDesc(definitions);
  const index = ordered.findIndex(
    (definition) => definition.currency_id === currencyId,
  );
  if (index === -1 || ordered.length < 2) {
    return null;
  }

  const coin = ordered[index];
  const nextLarger = ordered[index - 1];
  if (coin === undefined) {
    return null;
  }
  if (index === ordered.length - 1) {
    if (nextLarger === undefined) {
      return null;
    }
    return {
      direction: "per",
      count: nextLarger.unit_value / coin.unit_value,
      referenceCurrencyId: nextLarger.currency_id,
      referenceAbbreviation: nextLarger.abbreviation,
    };
  }

  for (let i = index + 1; i < ordered.length; i += 1) {
    const smaller = ordered[i];
    if (smaller !== undefined && coin.unit_value % smaller.unit_value === 0) {
      return {
        direction: "each",
        count: coin.unit_value / smaller.unit_value,
        referenceCurrencyId: smaller.currency_id,
        referenceAbbreviation: smaller.abbreviation,
      };
    }
  }
  return null;
};

export const planCurrencyDeletion = (
  definitions: readonly DefinitionRow[],
  balances: ReadonlyMap<number, number>,
  currencyId: number,
):
  | { ok: true; plan: CurrencyDeletionPlan }
  | { ok: false; error: CurrencyValidationError } => {
  const target = definitions.find(
    (definition) => definition.currency_id === currencyId,
  );
  if (target === undefined) {
    return { ok: false, error: { code: "not_found" } };
  }
  if (target.is_primary) {
    return { ok: false, error: { code: "primary_locked" } };
  }

  const remaining = sortByValueDesc(
    definitions.filter((definition) => definition.currency_id !== currencyId),
  );
  // Removing the smallest coin can leave a set whose new smallest coin no
  // longer divides the others, which would break exact change-making.
  const newSmallest = remaining.at(-1);
  if (
    newSmallest !== undefined &&
    remaining.some((coin) => coin.unit_value % newSmallest.unit_value !== 0)
  ) {
    return {
      ok: false,
      error: {
        code: "not_whole_multiple",
        smallestAbbreviation: newSmallest.abbreviation,
      },
    };
  }

  let remainingUnits = (balances.get(currencyId) ?? 0) * target.unit_value;
  const convertedPurse = new Map<number, number>();
  const nextBalances = new Map<number, number>();

  for (const coin of remaining) {
    const added = Math.floor(remainingUnits / coin.unit_value);
    if (added <= 0) {
      continue;
    }
    convertedPurse.set(coin.currency_id, added);
    nextBalances.set(
      coin.currency_id,
      (balances.get(coin.currency_id) ?? 0) + added,
    );
    remainingUnits -= added * coin.unit_value;
  }

  return {
    ok: true,
    plan: {
      nextBalances,
      convertedPurse,
      lostUnits: remainingUnits,
      lostCoins: remainingUnits / target.unit_value,
    },
  };
};
