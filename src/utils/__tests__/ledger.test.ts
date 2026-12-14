import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCurrencySystem } from "@/utils/currency";
import { buildLedgerRows, type LedgerEntry } from "@/utils/ledger";

const SYSTEM = buildCurrencySystem([
  { name: "Gold", abbreviation: "gp", unit_value: 100, sort_order: 0, is_primary: true, is_exchangeable: true },
  { name: "Silver", abbreviation: "sp", unit_value: 10, sort_order: 1, is_primary: false, is_exchangeable: true },
  { name: "Copper", abbreviation: "cp", unit_value: 1, sort_order: 2, is_primary: false, is_exchangeable: true },
]);

const toSqliteUtc = (date: Date): string =>
  date.toISOString().slice(0, 19).replace("T", " ");

const makeEntry = (
  ledger_id: number,
  timestamp: string | null,
  value_delta: number | null,
): LedgerEntry => ({
  ledger_id,
  message: "Entry",
  character_id: 1,
  timestamp,
  kind: "currency",
  event_type: "currency_spent",
  item_id: null,
  storage_location_id: null,
  quantity_delta: null,
  value_delta,
  note: null,
  activeItemId: null,
  restoreTarget: null,
});

describe("buildLedgerRows", () => {
  const reference = new Date(2026, 5, 15, 18, 0, 0);

  it("parses SQLite UTC timestamps into local Today/Yesterday groups with min–max span and signed deltas", () => {
    const todayStart = new Date(2026, 5, 15, 10, 0, 0);
    const todayLater = new Date(2026, 5, 15, 11, 30, 0);
    const yesterday = new Date(2026, 5, 14, 14, 0, 0);

    const rows = buildLedgerRows(
      [
        makeEntry(1, toSqliteUtc(todayLater), -15),
        makeEntry(2, toSqliteUtc(todayStart), 200),
        makeEntry(3, toSqliteUtc(yesterday), 0),
      ],
      SYSTEM,
      reference,
    );

    assert.equal(rows.length, 5);
    if (
      rows[0]?.type !== "day" ||
      rows[1]?.type !== "entry" ||
      rows[2]?.type !== "entry" ||
      rows[3]?.type !== "day" ||
      rows[4]?.type !== "entry"
    ) {
      assert.fail("unexpected ledger row sequence");
    }

    assert.equal(rows[0].title, `Today · ${rows[2].timeLabel} – ${rows[1].timeLabel}`);
    assert.equal(rows[1].deltaLabel, "-1 sp 5 cp");
    assert.equal(rows[1].isFirstInDay, true);
    assert.equal(rows[1].isLastInDay, false);
    assert.equal(rows[2].deltaLabel, "+2 gp");
    assert.equal(rows[2].isLastInDay, true);
    assert.equal(rows[3].title, `Yesterday · ${rows[4].timeLabel}`);
    assert.equal(rows[4].deltaLabel, "");
  });

  it("buckets invalid/null timestamps under 'Earlier' and omits deltas when currency system is null", () => {
    const rows = buildLedgerRows(
      [makeEntry(10, null, 500), makeEntry(11, "bad-date", -100)],
      null,
      reference,
    );
    assert.deepEqual(rows[0], { key: "day-unknown", type: "day", title: "Earlier" });
    if (rows[1]?.type !== "entry" || rows[2]?.type !== "entry") {
      assert.fail("expected entry rows");
    }
    assert.equal(rows[1].timeLabel, "");
    assert.equal(rows[1].deltaLabel, "");
    assert.equal(rows[2].deltaLabel, "");
  });
});
