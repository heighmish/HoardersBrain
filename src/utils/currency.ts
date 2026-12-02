import {
  formatDecimal,
  NonNegativeNumber,
  toNonNegative,
} from "@/utils/numbers";

/** `*Copper` denotes integer copper amounts; `*Cp` is reserved for local loop variables. */
export interface CoinPurse {
  platinum: number;
  gold: number;
  silver: number;
  copper: number;
}

export type CoinDenomination = "pp" | "gp" | "sp" | "cp";

export const COIN_DENOMINATIONS: readonly CoinDenomination[] = [
  "pp",
  "gp",
  "sp",
  "cp",
];

const DENOMINATION_TO_KEY: Record<CoinDenomination, keyof CoinPurse> = {
  pp: "platinum",
  gp: "gold",
  sp: "silver",
  cp: "copper",
};

const DENOMINATION_TO_COPPER: Record<CoinDenomination, number> = {
  pp: 1000,
  gp: 100,
  sp: 10,
  cp: 1,
};

export const toCoinPurse = (source: {
  platinum: number;
  gold: number;
  silver: number;
  copper: number;
}): CoinPurse => ({
  platinum: source.platinum,
  gold: source.gold,
  silver: source.silver,
  copper: source.copper,
});

export const purseToCopper = (coins: CoinPurse): number =>
  coins.platinum * 1000 + coins.gold * 100 + coins.silver * 10 + coins.copper;

export const calculateTotalGoldValue = (coins: CoinPurse): number =>
  purseToCopper(coins) / 100;

export const amountToCopper = (
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): number => Math.round(amount * DENOMINATION_TO_COPPER[denomination]);

export interface ItemValueLike {
  value: number | null;
  value_currency: CoinDenomination | null;
  quantity: number;
}

/** Total copper for one item stack, or 0 when unpriced or empty. */
export const itemStackCopper = (item: ItemValueLike): number => {
  if (
    item.value === null ||
    item.value_currency === null ||
    item.value <= 0 ||
    item.quantity <= 0
  ) {
    return 0;
  }
  return amountToCopper(
    toNonNegative(item.value * item.quantity),
    item.value_currency,
  );
};

export const sumItemCopperValue = (items: readonly ItemValueLike[]): number =>
  items.reduce((sum, item) => sum + itemStackCopper(item), 0);

export type PurseDeductionResult =
  | { status: "exact"; nextPurse: CoinPurse }
  | { status: "change"; nextPurse: CoinPurse }
  | { status: "insufficient"; availableGold: number };

export const deductFromPurse = (
  purse: CoinPurse,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): PurseDeductionResult => {
  const key = DENOMINATION_TO_KEY[denomination];
  const costCp = amountToCopper(amount, denomination);

  if (costCp <= 0) {
    return { status: "exact", nextPurse: { ...purse } };
  }

  if (Number.isInteger(amount) && purse[key] >= amount) {
    return {
      status: "exact",
      nextPurse: {
        ...purse,
        [key]: purse[key] - amount,
      },
    };
  }

  const totalCp = purseToCopper(purse);
  if (totalCp < costCp) {
    return {
      status: "insufficient",
      availableGold: totalCp / 100,
    };
  }

  // Convert remaining copper back into minimal change, preserving platinum
  // only when the remaining balance exceeds existing platinum-equivalent.
  const remainingCp = totalCp - costCp;
  const platinum = Math.min(purse.platinum, Math.floor(remainingCp / 1000));
  const afterPlatinum = remainingCp - platinum * 1000;
  const gold = Math.floor(afterPlatinum / 100);
  const afterGold = afterPlatinum - gold * 100;
  const silver = Math.floor(afterGold / 10);
  const copper = afterGold - silver * 10;

  return {
    status: "change",
    nextPurse: { platinum, gold, silver, copper },
  };
};

export const creditPurse = (
  purse: CoinPurse,
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): CoinPurse => {
  if (amount <= 0) {
    return { ...purse };
  }

  if (Number.isInteger(amount)) {
    const key = DENOMINATION_TO_KEY[denomination];
    return { ...purse, [key]: purse[key] + amount };
  }

  const addCp = amountToCopper(amount, denomination);
  if (addCp <= 0) {
    return { ...purse };
  }

  const next = { ...purse };
  let remainingCp = addCp;

  // Break fractional amounts down into smaller denominations without minting
  // coins higher than the denomination being credited.
  const startIndex = COIN_DENOMINATIONS.indexOf(denomination);
  for (const denom of COIN_DENOMINATIONS.slice(startIndex)) {
    const unit = DENOMINATION_TO_COPPER[denom];
    const count = Math.floor(remainingCp / unit);
    next[DENOMINATION_TO_KEY[denom]] += count;
    remainingCp -= count * unit;
  }

  return next;
};

export const formatCoinAmount = (
  amount: NonNegativeNumber,
  denomination: CoinDenomination,
): string => `${formatDecimal(amount)} ${denomination}`;

const DENOMINATION_PRECISION: Record<CoinDenomination, number> = {
  pp: 3,
  gp: 2,
  sp: 1,
  cp: 0,
};

// Purse deltas are integer copper, so display must divide back by the
// denomination's copper value at its exact precision — formatDecimal's
// two-place cap would hide sub-gold amounts like 0.004 pp.
export const formatCopperInDenomination = (
  copper: number,
  denomination: CoinDenomination,
): string => {
  const amount = copper / DENOMINATION_TO_COPPER[denomination];
  const fixed = amount.toFixed(DENOMINATION_PRECISION[denomination]);
  const trimmed = fixed.includes(".")
    ? fixed.replace(/0+$/, "").replace(/\.$/, "")
    : fixed;
  return `${trimmed} ${denomination}`;
};

const formatPurseParts = (
  purse: CoinPurse,
  units: readonly [string, string, string, string],
  separator: string,
  emptyFallback: string,
): string => {
  const entries: readonly [number, string][] = [
    [purse.platinum, units[0]],
    [purse.gold, units[1]],
    [purse.silver, units[2]],
    [purse.copper, units[3]],
  ];
  const parts = entries.flatMap(([amount, unit]) =>
    amount > 0 ? [`${amount}${unit}`] : [],
  );
  return parts.length > 0 ? parts.join(separator) : emptyFallback;
};

export const formatPurseSummary = (purse: CoinPurse): string =>
  formatPurseParts(purse, [" pp", " gp", " sp", " cp"], ", ", "0 gp");

export const formatCompactPurse = (purse: CoinPurse): string =>
  formatPurseParts(purse, ["p", "g", "s", "c"], " · ", "0g");
