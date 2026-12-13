import type { LedgerEventType, LedgerKind, Tag } from "@/db/schema";
import type { CurrencySystem } from "@/utils/currency";
import { parseLedgerTimestamp, toDayKey } from "@/utils/ledger";

export type WealthTimeRange = "7d" | "30d" | "all";
export type WealthChartMode = "purse" | "cashflow";

export interface WealthDayBucket {
  dayKey: string;
  label: string;
  endPurseUnits: number;
  earnedUnits: number;
  spentUnits: number;
  purseNormalized: number;
  earnedNormalized: number;
  spentNormalized: number;
}

export interface SpendingCategorySummary {
  key: string;
  label: string;
  spentUnits: number;
  share: number;
  entryCount: number;
}

export interface WealthHistorySummary {
  currentPurseUnits: number;
  currentGearUnits: number;
  currentNetWorthUnits: number;
  periodEarnedUnits: number;
  periodSpentUnits: number;
  periodNetUnits: number;
  buckets: readonly WealthDayBucket[];
  spendingCategories: readonly SpendingCategorySummary[];
  hasActivity: boolean;
}

export interface WealthLedgerEntry {
  timestamp: string | null;
  kind: LedgerKind;
  event_type: LedgerEventType | null;
  item_id: number | null;
  value_delta: number | null;
}

type WealthItemTag = Pick<
  Tag,
  "tag_id" | "name" | "parent_tag_id" | "sort_order"
>;

interface WealthHistoryInput {
  ledgerEntries: readonly WealthLedgerEntry[];
  currentPurseUnits: number;
  currentGearUnits: number;
  tagsByItemId: ReadonlyMap<number, readonly WealthItemTag[]>;
  range: WealthTimeRange;
  referenceDate?: Date;
}

export const WEALTH_TIME_RANGE_OPTIONS: readonly {
  value: WealthTimeRange;
  label: string;
}[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "all", label: "All time" },
];

export const WEALTH_CHART_MODE_OPTIONS: readonly {
  value: WealthChartMode;
  label: string;
}[] = [
  { value: "purse", label: "Purse" },
  { value: "cashflow", label: "Cash flow" },
];

const MAX_CHART_BUCKETS = 30;

const BUCKET_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

const precisionFor = (unitValue: number): number => {
  let places = 0;
  for (let scale = 1; scale < unitValue && places < 6; scale *= 10) {
    places += 1;
  }
  return places;
};

const primaryUnitValue = (system: CurrencySystem): number => {
  const lower = system.primaryDenomination.toLowerCase();
  const definition = system.definitions.find(
    (entry) => entry.abbreviation.toLowerCase() === lower,
  );
  return definition === undefined
    ? 1
    : Math.max(1, Math.round(definition.unit_value));
};

// Divides smallest-coin ledger units directly by the primary coin's unit_value
// (not system.baseUnit) so historical sub-baseUnit deltas format without rounding loss.
export const formatLedgerUnitsInPrimary = (
  system: CurrencySystem,
  units: number,
): string => {
  if (!Number.isFinite(units) || units === 0) {
    return `0 ${system.primaryDenomination}`;
  }
  const unitValue = primaryUnitValue(system);
  const fixed = (units / unitValue).toFixed(precisionFor(unitValue));
  const trimmed = fixed.includes(".")
    ? fixed.replace(/0+$/, "").replace(/\.$/, "")
    : fixed;
  const normalized = trimmed === "-0" ? "0" : trimmed;
  return `${normalized} ${system.primaryDenomination}`;
};

const pickPrimaryTag = (
  tags: readonly WealthItemTag[],
): WealthItemTag | undefined => {
  let bestTopLevel: WealthItemTag | undefined;
  let bestAny: WealthItemTag | undefined;

  for (const tag of tags) {
    if (
      bestAny === undefined ||
      tag.sort_order < bestAny.sort_order ||
      (tag.sort_order === bestAny.sort_order && tag.tag_id < bestAny.tag_id)
    ) {
      bestAny = tag;
    }
    if (tag.parent_tag_id === null) {
      if (
        bestTopLevel === undefined ||
        tag.sort_order < bestTopLevel.sort_order ||
        (tag.sort_order === bestTopLevel.sort_order &&
          tag.tag_id < bestTopLevel.tag_id)
      ) {
        bestTopLevel = tag;
      }
    }
  }

  return bestTopLevel ?? bestAny;
};

const cutoffDayKeyFor = (
  range: WealthTimeRange,
  referenceDate: Date,
): string | null => {
  if (range === "all") {
    return null;
  }
  const spanDays = range === "7d" ? 7 : 30;
  const cutoff = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - (spanDays - 1),
  );
  return toDayKey(cutoff);
};

interface DayAccumulator {
  dayKey: string;
  date: Date;
  netUnits: number;
  earnedUnits: number;
  spentUnits: number;
}

interface ParsedDeltaEntry {
  dayKey: string;
  entry: WealthLedgerEntry;
  delta: number;
}

export const computeWealthHistory = (
  input: WealthHistoryInput,
): WealthHistorySummary => {
  const currentPurseUnits = Math.max(
    0,
    Number.isFinite(input.currentPurseUnits)
      ? Math.round(input.currentPurseUnits)
      : 0,
  );
  const currentGearUnits = Math.max(
    0,
    Number.isFinite(input.currentGearUnits)
      ? Math.round(input.currentGearUnits)
      : 0,
  );
  const currentNetWorthUnits = currentPurseUnits + currentGearUnits;
  const referenceDate = input.referenceDate ?? new Date();
  const cutoffDayKey = cutoffDayKeyFor(input.range, referenceDate);

  const dayMap = new Map<string, DayAccumulator>();
  const parsedEntries: ParsedDeltaEntry[] = [];

  for (const entry of input.ledgerEntries) {
    if (entry.value_delta === null || !Number.isFinite(entry.value_delta)) {
      continue;
    }
    const delta = Math.round(entry.value_delta);
    if (delta === 0) {
      continue;
    }
    const parsed = parseLedgerTimestamp(entry.timestamp);
    if (parsed === null) {
      continue;
    }
    const dayKey = toDayKey(parsed);
    parsedEntries.push({ dayKey, entry, delta });

    let acc = dayMap.get(dayKey);
    if (acc === undefined) {
      acc = {
        dayKey,
        date: new Date(
          parsed.getFullYear(),
          parsed.getMonth(),
          parsed.getDate(),
        ),
        netUnits: 0,
        earnedUnits: 0,
        spentUnits: 0,
      };
      dayMap.set(dayKey, acc);
    }

    acc.netUnits += delta;
    if (delta > 0) {
      acc.earnedUnits += delta;
    } else {
      acc.spentUnits += Math.abs(delta);
    }
  }

  const allDaysAsc = [...dayMap.values()].sort((a, b) =>
    a.dayKey.localeCompare(b.dayKey),
  );

  const endPurseByDay = new Map<string, number>();
  let runningPurse = currentPurseUnits;
  for (let index = allDaysAsc.length - 1; index >= 0; index -= 1) {
    const day = allDaysAsc[index];
    if (day === undefined) {
      continue;
    }
    endPurseByDay.set(day.dayKey, Math.max(0, runningPurse));
    runningPurse -= day.netUnits;
  }

  const windowDays =
    cutoffDayKey === null
      ? allDaysAsc
      : allDaysAsc.filter((day) => day.dayKey >= cutoffDayKey);

  let periodEarnedUnits = 0;
  let periodSpentUnits = 0;
  for (const day of windowDays) {
    periodEarnedUnits += day.earnedUnits;
    periodSpentUnits += day.spentUnits;
  }
  const periodNetUnits = periodEarnedUnits - periodSpentUnits;

  const chartDays =
    windowDays.length > MAX_CHART_BUCKETS
      ? windowDays.slice(-MAX_CHART_BUCKETS)
      : windowDays;

  let maxPurse = 0;
  let maxCashflow = 0;
  for (const day of chartDays) {
    const endPurse = endPurseByDay.get(day.dayKey) ?? 0;
    if (endPurse > maxPurse) {
      maxPurse = endPurse;
    }
    if (day.earnedUnits > maxCashflow) {
      maxCashflow = day.earnedUnits;
    }
    if (day.spentUnits > maxCashflow) {
      maxCashflow = day.spentUnits;
    }
  }

  const buckets: WealthDayBucket[] = chartDays.map((day) => {
    const endPurseUnits = endPurseByDay.get(day.dayKey) ?? 0;
    return {
      dayKey: day.dayKey,
      label: BUCKET_DATE_FORMATTER.format(day.date),
      endPurseUnits,
      earnedUnits: day.earnedUnits,
      spentUnits: day.spentUnits,
      purseNormalized: maxPurse > 0 ? endPurseUnits / maxPurse : 0,
      earnedNormalized: maxCashflow > 0 ? day.earnedUnits / maxCashflow : 0,
      spentNormalized: maxCashflow > 0 ? day.spentUnits / maxCashflow : 0,
    };
  });

  const categoryMap = new Map<
    string,
    { key: string; label: string; spentUnits: number; entryCount: number }
  >();

  for (const { dayKey, entry, delta } of parsedEntries) {
    if (delta >= 0) {
      continue;
    }
    if (cutoffDayKey !== null && dayKey < cutoffDayKey) {
      continue;
    }

    let key: string;
    let label: string;
    if (entry.kind === "currency") {
      key = "services";
      label = "Services & Currency";
    } else {
      const itemTags =
        entry.item_id !== null
          ? input.tagsByItemId.get(entry.item_id)
          : undefined;
      const primaryTag =
        itemTags !== undefined ? pickPrimaryTag(itemTags) : undefined;
      if (primaryTag !== undefined) {
        key = `tag:${primaryTag.tag_id}`;
        label = primaryTag.name;
      } else {
        key = "untagged";
        label = "Other items";
      }
    }

    const spent = Math.abs(delta);
    const existing = categoryMap.get(key);
    if (existing !== undefined) {
      existing.spentUnits += spent;
      existing.entryCount += 1;
    } else {
      categoryMap.set(key, {
        key,
        label,
        spentUnits: spent,
        entryCount: 1,
      });
    }
  }

  const spendingCategories: SpendingCategorySummary[] = [
    ...categoryMap.values(),
  ]
    .map((category) => ({
      ...category,
      share: periodSpentUnits > 0 ? category.spentUnits / periodSpentUnits : 0,
    }))
    .sort(
      (a, b) => b.spentUnits - a.spentUnits || a.label.localeCompare(b.label),
    );

  return {
    currentPurseUnits,
    currentGearUnits,
    currentNetWorthUnits,
    periodEarnedUnits,
    periodSpentUnits,
    periodNetUnits,
    buckets,
    spendingCategories,
    hasActivity: buckets.length > 0,
  };
};
