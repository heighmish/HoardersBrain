// Ledger rows store `CURRENT_TIMESTAMP` (UTC, `YYYY-MM-DD HH:MM:SS`) by
// default, so parsing must append the missing zone before `Date` reads it as
// local time.

import type { Ledger } from "@/db/schema";
import {
  formatSignedLedgerCopper,
  type CurrencySystem,
} from "@/utils/currency";

const SQLITE_TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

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

const formatLedgerDayHeading = (date: Date, now?: Date): string => {
  const reference = now ?? new Date();
  const today = startOfLocalDay(reference);
  const difference = Math.round((today - startOfLocalDay(date)) / DAY_MS);

  if (difference === 0) {
    return "Today";
  }
  if (difference === 1) {
    return "Yesterday";
  }

  const sameYear = date.getFullYear() === reference.getFullYear();
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
};

export const formatLedgerTime = (date: Date): string =>
  date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

interface LedgerDayGroup<T> {
  dayKey: string;
  title: string;
  entries: T[];
}

const UNKNOWN_DAY_KEY = "unknown";

export const groupLedgerEntriesByDay = <T extends { timestamp: string | null }>(
  entries: readonly T[],
  now?: Date,
): LedgerDayGroup<T>[] => {
  const reference = now ?? new Date();
  const groups = new Map<string, LedgerDayGroup<T>>();

  for (const entry of entries) {
    const parsed = parseLedgerTimestamp(entry.timestamp);
    const dayKey =
      parsed === null
        ? UNKNOWN_DAY_KEY
        : `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
    const existing = groups.get(dayKey);
    if (existing !== undefined) {
      existing.entries.push(entry);
      continue;
    }
    groups.set(dayKey, {
      dayKey,
      title:
        parsed === null ? "Earlier" : formatLedgerDayHeading(parsed, reference),
      entries: [entry],
    });
  }

  return [...groups.values()];
};

export type LedgerRow =
  | { key: string; type: "day"; title: string }
  | {
      key: string;
      type: "entry";
      entry: Ledger;
      deltaLabel: string;
      isFirstInDay: boolean;
      isLastInDay: boolean;
    };

export const buildLedgerRows = (
  entries: readonly Ledger[],
  /** Null while currencies load; delta labels stay empty until then. */
  system: CurrencySystem | null,
): LedgerRow[] => {
  const rows: LedgerRow[] = [];
  for (const group of groupLedgerEntriesByDay(entries)) {
    rows.push({
      key: `day-${group.dayKey}`,
      type: "day",
      title: group.title,
    });
    group.entries.forEach((entry, index) => {
      rows.push({
        key: `entry-${entry.ledger_id}`,
        type: "entry",
        entry,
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
