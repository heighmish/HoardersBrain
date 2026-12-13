import {
  baseToLedgerCopper,
  itemStackBase,
  type CurrencySystem,
} from "@/utils/currency";
import { parseLedgerTimestamp, toDayKey } from "@/utils/ledger";

export interface NetWorthLedgerEntry {
  timestamp: string | null;
  value_delta: number | null;
  quantity_delta: number | null;
  item_value: number | null;
  item_value_currency: string | null;
}

interface NetWorthPoint {
  key: string;
  label: string;
  units: number;
}

export interface NetWorthSeries {
  points: readonly NetWorthPoint[];
  axisMaxUnits: number;
  ticks: readonly number[];
}

interface NetWorthSeriesInput {
  system: CurrencySystem;
  entries: readonly NetWorthLedgerEntry[];
  currentNetWorthUnits: number;
}

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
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

const NICE_STEPS = [1, 2, 3, 4, 5, 6, 8, 10] as const;

const niceCeiling = (value: number): number => {
  if (!Number.isFinite(value) || value <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const step = NICE_STEPS.find((candidate) => normalized <= candidate) ?? 10;
  return step * magnitude;
};

const gearDeltaUnitsFor = (
  system: CurrencySystem,
  entry: NetWorthLedgerEntry,
): number => {
  if (
    entry.quantity_delta === null ||
    entry.quantity_delta === 0 ||
    entry.item_value === null ||
    entry.item_value_currency === null
  ) {
    return 0;
  }
  const stackBase = itemStackBase(system, {
    value: entry.item_value,
    value_currency: entry.item_value_currency,
    quantity: Math.abs(entry.quantity_delta),
  });
  if (stackBase === 0) {
    return 0;
  }
  const units = baseToLedgerCopper(system, stackBase);
  return entry.quantity_delta > 0 ? units : -units;
};

interface DayAccumulator {
  dayKey: string;
  date: Date;
  netDelta: number;
}

export const computeNetWorthSeries = ({
  system,
  entries,
  currentNetWorthUnits,
}: NetWorthSeriesInput): NetWorthSeries => {
  const current = Math.max(
    0,
    Number.isFinite(currentNetWorthUnits)
      ? Math.round(currentNetWorthUnits)
      : 0,
  );
  const dayMap = new Map<string, DayAccumulator>();

  for (const entry of entries) {
    const purseDelta =
      entry.value_delta !== null && Number.isFinite(entry.value_delta)
        ? Math.round(entry.value_delta)
        : 0;
    const gearDelta = gearDeltaUnitsFor(system, entry);
    if (purseDelta === 0 && gearDelta === 0) {
      continue;
    }

    const parsed = parseLedgerTimestamp(entry.timestamp);
    if (parsed === null) {
      continue;
    }

    const dayKey = toDayKey(parsed);
    const existing = dayMap.get(dayKey);
    if (existing !== undefined) {
      existing.netDelta += purseDelta + gearDelta;
      continue;
    }
    dayMap.set(dayKey, {
      dayKey,
      date: new Date(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
      ),
      netDelta: purseDelta + gearDelta,
    });
  }

  const daysAsc = [...dayMap.values()].sort((a, b) =>
    a.dayKey.localeCompare(b.dayKey),
  );

  if (daysAsc.length === 0) {
    return { points: [], axisMaxUnits: 0, ticks: [] };
  }

  const endUnits = Array.from({ length: daysAsc.length }, () => 0);
  let running = current;
  for (let i = daysAsc.length - 1; i >= 0; i -= 1) {
    const day = daysAsc[i];
    if (day === undefined) continue;
    endUnits[i] = Math.max(0, running);
    running -= day.netDelta;
  }

  const points: NetWorthPoint[] = daysAsc.map((day, index) => ({
    key: day.dayKey,
    label: DATE_FORMATTER.format(day.date),
    units: endUnits[index] ?? 0,
  }));

  if (points.length === 1) {
    const first = daysAsc[0];
    const end = points[0];
    if (first !== undefined && end !== undefined) {
      points.unshift({
        key: "start",
        label: "Start",
        units: Math.max(0, end.units - first.netDelta),
      });
    }
  }

  let peakUnits = 0;
  for (const point of points) {
    if (point.units > peakUnits) {
      peakUnits = point.units;
    }
  }

  const unitValue = primaryUnitValue(system);
  const axisMaxUnits = Math.max(
    unitValue,
    Math.round(niceCeiling(peakUnits / unitValue) * unitValue),
  );

  return {
    points,
    axisMaxUnits,
    ticks: [axisMaxUnits, Math.round(axisMaxUnits / 2), 0],
  };
};
