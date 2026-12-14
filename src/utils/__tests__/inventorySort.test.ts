import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCurrencySystem } from "@/utils/currency";
import {
  cycleInventorySort,
  sortInventoryItems,
} from "@/utils/inventorySort";

const SYSTEM = buildCurrencySystem([
  { name: "Gold", abbreviation: "gp", unit_value: 100, sort_order: 0, is_primary: true, is_exchangeable: true },
  { name: "Silver", abbreviation: "sp", unit_value: 10, sort_order: 1, is_primary: false, is_exchangeable: true },
]);

describe("inventory sorting invariants", () => {
  const items = [
    { name: "Dagger", quantity: 1, weight: 1, value: 2, value_currency: "gp" },
    { name: "Arrows", quantity: 20, weight: 0.05, value: 5, value_currency: "sp" },
    { name: "Zeta Relic", quantity: 1, weight: 0.5, value: null, value_currency: null },
    { name: "Alpha Note", quantity: 1, weight: 0, value: null, value_currency: null },
    { name: "Shield", quantity: 2, weight: 6, value: 2, value_currency: "gp" },
  ];

  it("cycles sort state cleanly (name asc->desc->null, numeric desc->asc->null)", () => {
    const n1 = cycleInventorySort(null, "name");
    assert.deepEqual(n1, { key: "name", direction: "asc" });
    assert.deepEqual(cycleInventorySort(n1, "name"), { key: "name", direction: "desc" });
    assert.equal(cycleInventorySort({ key: "name", direction: "desc" }, "name"), null);

    const v1 = cycleInventorySort(null, "value");
    assert.deepEqual(v1, { key: "value", direction: "desc" });
    assert.deepEqual(cycleInventorySort(v1, "weight"), { key: "weight", direction: "desc" });
  });

  it("sorts weight by total stack weight with name tiebreak", () => {
    assert.equal(sortInventoryItems(items, null, SYSTEM), items);
    assert.deepEqual(
      sortInventoryItems(items, { key: "weight", direction: "desc" }, SYSTEM).map((i) => i.name),
      ["Shield", "Arrows", "Dagger", "Zeta Relic", "Alpha Note"],
    );
    assert.deepEqual(
      sortInventoryItems(items, { key: "weight", direction: "asc" }, SYSTEM).map((i) => i.name),
      ["Alpha Note", "Zeta Relic", "Arrows", "Dagger", "Shield"],
    );
  });

  it("sorts value by unit then stack and keeps unpriced items pinned to the bottom in BOTH directions", () => {
    assert.deepEqual(
      sortInventoryItems(items, { key: "value", direction: "desc" }, SYSTEM).map((i) => i.name),
      ["Shield", "Dagger", "Arrows", "Alpha Note", "Zeta Relic"],
    );
    assert.deepEqual(
      sortInventoryItems(items, { key: "value", direction: "asc" }, SYSTEM).map((i) => i.name),
      ["Arrows", "Dagger", "Shield", "Alpha Note", "Zeta Relic"],
    );

    const withToken = [
      ...items,
      { name: "Guild Token", quantity: 1, weight: 0, value: 50, value_currency: "tk" },
    ];
    const ascWithToken = sortInventoryItems(
      withToken,
      { key: "value", direction: "asc" },
      SYSTEM,
    );
    assert.equal(ascWithToken[0]?.name, "Guild Token");
    assert.deepEqual(
      ascWithToken.slice(-2).map((i) => i.name),
      ["Alpha Note", "Zeta Relic"],
    );
  });
});
