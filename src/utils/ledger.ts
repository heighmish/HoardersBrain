// Ledger rows store `CURRENT_TIMESTAMP` (UTC, `YYYY-MM-DD HH:MM:SS`) by
// default, so parsing must append the missing zone before `Date` reads it as
// local time.

import type { Ledger } from "@/db/schema";
import {
  formatSignedLedgerCopper,
  type CurrencySystem,
} from "@/utils/currency";

export type LedgerRestoreTarget = "item" | "container";

/** A ledger row plus the row-level state computed by the window query. */
export type LedgerEntry = Ledger & {
  activeItemId: number | null;
  restoreTarget: LedgerRestoreTarget | null;
};

const SQLITE_TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

// Module-level formatters: constructing `Intl.DateTimeFormat` allocates ICU
// state, so doing it per row render stalls long ledger lists.
const TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

const DAY_SAME_YEAR_FORMATTER = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
});

const DAY_OTHER_YEAR_FORMATTER = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const parseLedgerTimestamp = (timestamp: string | null): Date | null => {
  if (timestamp === null || timestamp.length === 0) {
    return null;
  }
  const normalized = SQLITE_TIMESTAMP.test(timestamp)
    ? `${timestamp.replace(" ", "T")}Z`
    : timestamp;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const startOfLocalDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

const DAY_MS = 24 * 60 * 60 * 1000;

const formatLedgerDayHeading = (date: Date, reference: Date): string => {
  const today = startOfLocalDay(reference);
  const difference = Math.round((today - startOfLocalDay(date)) / DAY_MS);

  if (difference === 0) {
    return "Today";
  }
  if (difference === 1) {
    return "Yesterday";
  }

  const formatter =
    date.getFullYear() === reference.getFullYear()
      ? DAY_SAME_YEAR_FORMATTER
      : DAY_OTHER_YEAR_FORMATTER;
  return formatter.format(date);
};

const formatDayRangeHeading = (
  minDate: Date,
  maxDate: Date,
  reference: Date,
): string => {
  const day = formatLedgerDayHeading(minDate, reference);
  const startTime = TIME_FORMATTER.format(minDate);
  const endTime = TIME_FORMATTER.format(maxDate);
  return startTime === endTime
    ? `${day} · ${startTime}`
    : `${day} · ${startTime} – ${endTime}`;
};

const UNKNOWN_DAY_KEY = "unknown";

export const toDayKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

interface LedgerDayGroupEntry {
  entry: LedgerEntry;
  timeLabel: string;
}

interface DayBucket {
  dayKey: string;
  minDate: Date | null;
  maxDate: Date | null;
  entries: LedgerDayGroupEntry[];
}

interface LedgerDayGroup {
  dayKey: string;
  title: string;
  entries: LedgerDayGroupEntry[];
}

const groupLedgerEntriesByDay = (
  entries: readonly LedgerEntry[],
  reference: Date,
): LedgerDayGroup[] => {
  const buckets = new Map<string, DayBucket>();

  for (const entry of entries) {
    const parsed = parseLedgerTimestamp(entry.timestamp);
    const dayKey = parsed === null ? UNKNOWN_DAY_KEY : toDayKey(parsed);
    const item: LedgerDayGroupEntry = {
      entry,
      timeLabel: parsed === null ? "" : TIME_FORMATTER.format(parsed),
    };
    const existing = buckets.get(dayKey);
    if (existing !== undefined) {
      existing.entries.push(item);
      if (parsed !== null) {
        if (existing.minDate === null || parsed < existing.minDate) {
          existing.minDate = parsed;
        }
        if (existing.maxDate === null || parsed > existing.maxDate) {
          existing.maxDate = parsed;
        }
      }
      continue;
    }
    buckets.set(dayKey, {
      dayKey,
      minDate: parsed,
      maxDate: parsed,
      entries: [item],
    });
  }

  return [...buckets.values()].map((bucket) => ({
    dayKey: bucket.dayKey,
    title:
      bucket.minDate === null || bucket.maxDate === null
        ? "Earlier"
        : formatDayRangeHeading(bucket.minDate, bucket.maxDate, reference),
    entries: bucket.entries,
  }));
};

export type LedgerRow =
  | { key: string; type: "day"; title: string }
  | {
      key: string;
      type: "entry";
      entry: LedgerEntry;
      timeLabel: string;
      deltaLabel: string;
      isFirstInDay: boolean;
      isLastInDay: boolean;
    };

export const buildLedgerRows = (
  entries: readonly LedgerEntry[],
  /** Null while currencies load; delta labels stay empty until then. */
  system: CurrencySystem | null,
): LedgerRow[] => {
  const rows: LedgerRow[] = [];
  const reference = new Date();

  for (const group of groupLedgerEntriesByDay(entries, reference)) {
    rows.push({
      key: `day-${group.dayKey}`,
      type: "day",
      title: group.title,
    });

    group.entries.forEach(({ entry, timeLabel }, index) => {
      rows.push({
        key: `entry-${entry.ledger_id}`,
        type: "entry",
        entry,
        timeLabel,
        deltaLabel:
          system !== null &&
          entry.value_delta !== null &&
          entry.value_delta !== 0
            ? formatSignedLedgerCopper(system, entry.value_delta)
            : "",
        isFirstInDay: index === 0,
        isLastInDay: index === group.entries.length - 1,
      });
    });
  }

  return rows;
};
