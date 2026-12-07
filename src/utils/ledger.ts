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

const parseLedgerTimestamp = (timestamp: string | null): Date | null => {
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

const UNKNOWN_DAY_KEY = "unknown";

interface LedgerTimestampInfo {
  parsed: Date | null;
  dayKey: string;
  timeLabel: string;
}

const toDayKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const describeTimestamp = (timestamp: string | null): LedgerTimestampInfo => {
  const parsed = parseLedgerTimestamp(timestamp);
  if (parsed === null) {
    return { parsed, dayKey: UNKNOWN_DAY_KEY, timeLabel: "" };
  }
  return {
    parsed,
    dayKey: toDayKey(parsed),
    timeLabel: TIME_FORMATTER.format(parsed),
  };
};

interface LedgerDayGroupEntry {
  entry: LedgerEntry;
  timeLabel: string;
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
  const groups = new Map<string, LedgerDayGroup>();

  for (const entry of entries) {
    const info = describeTimestamp(entry.timestamp);
    const existing = groups.get(info.dayKey);
    if (existing !== undefined) {
      existing.entries.push({ entry, timeLabel: info.timeLabel });
      continue;
    }
    groups.set(info.dayKey, {
      dayKey: info.dayKey,
      title:
        info.parsed === null
          ? "Earlier"
          : formatLedgerDayHeading(info.parsed, reference),
      entries: [{ entry, timeLabel: info.timeLabel }],
    });
  }

  return [...groups.values()];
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
