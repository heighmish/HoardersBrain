import type { Item, Ledger } from "@/db/schema";

// Ledger rows store `CURRENT_TIMESTAMP` (UTC, `YYYY-MM-DD HH:MM:SS`) by
// default, so parsing must append the missing zone before `Date` reads it as
// local time.

const SQLITE_TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

const ITEM_USE_COALESCE_WINDOW_MS = 30 * 60 * 1000;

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

export const formatItemUseMessage = (
  itemName: string,
  usedCount: number,
): string =>
  usedCount > 1 ? `Used ${itemName} x${usedCount}` : `Used ${itemName}`;

export interface CoalescedItemUseUpdate {
  quantityDelta: number;
  message: string;
}

/**
 * Returns the next coalesced delta/message when a quick-use can fold into the
 * character's immediately preceding `item_used` ledger row within the rolling
 * window (measured from that row's latest timestamp), or `null` to insert a
 * fresh row.
 */
export const resolveCoalescedItemUse = (
  latest: Pick<
    Ledger,
    | "event_type"
    | "item_id"
    | "storage_location_id"
    | "note"
    | "quantity_delta"
    | "message"
    | "timestamp"
  >,
  item: Pick<Item, "item_id" | "storage_location_id" | "name">,
  nowMs: number,
): CoalescedItemUseUpdate | null => {
  if (latest.event_type !== "item_used") {
    return null;
  }
  if (latest.item_id !== item.item_id) {
    return null;
  }
  if (latest.storage_location_id !== item.storage_location_id) {
    return null;
  }
  if (latest.note !== null) {
    return null;
  }

  const quantityDelta = latest.quantity_delta;
  if (quantityDelta === null || quantityDelta >= 0) {
    return null;
  }

  // Guard against retroactively rewriting the message when the item was
  // renamed between uses without a ledger entry.
  if (
    latest.message !== formatItemUseMessage(item.name, Math.abs(quantityDelta))
  ) {
    return null;
  }

  const latestDate = parseLedgerTimestamp(latest.timestamp);
  if (latestDate === null) {
    return null;
  }

  // 1s tolerance covers CURRENT_TIMESTAMP second truncation and clock jitter.
  const elapsedMs = nowMs - latestDate.getTime();
  if (elapsedMs < -1000 || elapsedMs > ITEM_USE_COALESCE_WINDOW_MS) {
    return null;
  }

  const nextDelta = quantityDelta - 1;
  return {
    quantityDelta: nextDelta,
    message: formatItemUseMessage(item.name, Math.abs(nextDelta)),
  };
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

const COPPER_UNITS: readonly [number, string][] = [
  [100, "gp"],
  [10, "sp"],
  [1, "cp"],
];

export const formatSignedCopper = (copperDelta: number): string => {
  const rounded = Math.round(copperDelta);
  if (!Number.isFinite(copperDelta) || rounded === 0) {
    return "0 gp";
  }

  const sign = rounded > 0 ? "+" : "-";
  let remaining = Math.abs(rounded);
  const parts: string[] = [];
  for (const [unitValue, unitLabel] of COPPER_UNITS) {
    const count = Math.floor(remaining / unitValue);
    if (count > 0) {
      parts.push(`${count} ${unitLabel}`);
      remaining -= count * unitValue;
    }
  }

  return `${sign}${parts.join(" ")}`;
};

export interface LedgerDayGroup<T> {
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
