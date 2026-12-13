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

const toDayKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

interface LedgerGroupEntry {
  entry: LedgerEntry;
  timeLabel: string;
}

interface LedgerGroup {
  groupKey: string;
  title: string;
  entries: LedgerGroupEntry[];
}

export type LedgerGroupBy = "day" | "session";

const EARLIER_TITLE = "Earlier";

const groupLedgerEntriesByDay = (
  entries: readonly LedgerEntry[],
  reference: Date,
): LedgerGroup[] => {
  const groups = new Map<string, LedgerGroup>();

  for (const entry of entries) {
    const parsed = parseLedgerTimestamp(entry.timestamp);
    const groupKey = parsed === null ? UNKNOWN_DAY_KEY : toDayKey(parsed);
    const item: LedgerGroupEntry = {
      entry,
      timeLabel: parsed === null ? "" : TIME_FORMATTER.format(parsed),
    };
    const existing = groups.get(groupKey);
    if (existing !== undefined) {
      existing.entries.push(item);
      continue;
    }
    groups.set(groupKey, {
      groupKey,
      title:
        parsed === null
          ? EARLIER_TITLE
          : formatLedgerDayHeading(parsed, reference),
      entries: [item],
    });
  }

  return [...groups.values()];
};

const SESSION_GAP_MS = 4 * 60 * 60 * 1000;

const formatSessionHeading = (
  minDate: Date,
  maxDate: Date,
  reference: Date,
): string => {
  const startDay = formatLedgerDayHeading(minDate, reference);
  const startTime = TIME_FORMATTER.format(minDate);
  const endTime = TIME_FORMATTER.format(maxDate);

  if (toDayKey(minDate) !== toDayKey(maxDate)) {
    return `${startDay} · ${startTime} – ${formatLedgerDayHeading(maxDate, reference)} ${endTime}`;
  }
  if (startTime === endTime) {
    return `${startDay} · ${startTime}`;
  }
  return `${startDay} · ${startTime} – ${endTime}`;
};

interface SessionRun {
  entries: LedgerGroupEntry[];
  minDate: Date;
  maxDate: Date;
  lastDate: Date;
  minLedgerId: number;
}

const groupLedgerEntriesBySession = (
  entries: readonly LedgerEntry[],
  reference: Date,
): LedgerGroup[] => {
  const runs: SessionRun[] = [];
  const earlier: LedgerGroupEntry[] = [];
  let earlierFirst = false;

  for (const entry of entries) {
    const parsed = parseLedgerTimestamp(entry.timestamp);
    if (parsed === null) {
      if (runs.length === 0) earlierFirst = true;
      earlier.push({ entry, timeLabel: "" });
      continue;
    }

    const item: LedgerGroupEntry = {
      entry,
      timeLabel: TIME_FORMATTER.format(parsed),
    };
    const current = runs.at(-1);
    if (
      current !== undefined &&
      Math.abs(parsed.getTime() - current.lastDate.getTime()) <= SESSION_GAP_MS
    ) {
      current.entries.push(item);
      current.lastDate = parsed;
      if (parsed < current.minDate) current.minDate = parsed;
      if (parsed > current.maxDate) current.maxDate = parsed;
      if (entry.ledger_id < current.minLedgerId) {
        current.minLedgerId = entry.ledger_id;
      }
      continue;
    }

    runs.push({
      entries: [item],
      minDate: parsed,
      maxDate: parsed,
      lastDate: parsed,
      minLedgerId: entry.ledger_id,
    });
  }

  const groups: LedgerGroup[] = runs.map((run) => ({
    groupKey: String(run.minLedgerId),
    title: formatSessionHeading(run.minDate, run.maxDate, reference),
    entries: run.entries,
  }));

  if (earlier.length > 0) {
    const earlierGroup: LedgerGroup = {
      groupKey: UNKNOWN_DAY_KEY,
      title: EARLIER_TITLE,
      entries: earlier,
    };
    return earlierFirst ? [earlierGroup, ...groups] : [...groups, earlierGroup];
  }

  return groups;
};

const GROUP_LEDGER_ENTRIES: Record<
  LedgerGroupBy,
  (entries: readonly LedgerEntry[], reference: Date) => LedgerGroup[]
> = {
  day: groupLedgerEntriesByDay,
  session: groupLedgerEntriesBySession,
};

export type LedgerRow =
  | { key: string; type: "section"; title: string }
  | {
      key: string;
      type: "entry";
      entry: LedgerEntry;
      timeLabel: string;
      deltaLabel: string;
      isFirstInGroup: boolean;
      isLastInGroup: boolean;
    };

export const buildLedgerRows = (
  entries: readonly LedgerEntry[],
  /** Null while currencies load; delta labels stay empty until then. */
  system: CurrencySystem | null,
  groupBy: LedgerGroupBy,
): LedgerRow[] => {
  const rows: LedgerRow[] = [];
  const reference = new Date();

  for (const group of GROUP_LEDGER_ENTRIES[groupBy](entries, reference)) {
    rows.push({
      key: `${groupBy}-${group.groupKey}`,
      type: "section",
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
        isFirstInGroup: index === 0,
        isLastInGroup: index === group.entries.length - 1,
      });
    });
  }

  return rows;
};
