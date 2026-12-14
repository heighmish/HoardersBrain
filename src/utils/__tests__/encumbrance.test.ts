import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summarizeEncumbrance } from "@/utils/encumbrance";

describe("summarizeEncumbrance", () => {
  it("counts carrying containers and non-fixed contents, excluding fixed-weight contents, non-carrying containers, and orphans", () => {
    const containers = [
      { storage_location_id: 1, weight: 5, carrying: true, is_fixed_weight: false },
      { storage_location_id: 2, weight: 15, carrying: true, is_fixed_weight: true },
      { storage_location_id: 3, weight: 30, carrying: false, is_fixed_weight: false },
    ];
    const items = [
      { storage_location_id: 1, weight: 2, quantity: 3 }, // +6
      { storage_location_id: 2, weight: 50, quantity: 4 }, // excluded (fixed-weight)
      { storage_location_id: 3, weight: 10, quantity: 2 }, // excluded (not carrying)
      { storage_location_id: 99, weight: 100, quantity: 1 }, // excluded (orphan)
    ];

    const summary = summarizeEncumbrance(items, containers, 100);
    assert.equal(summary.carried, 26); // 5 + 15 + 6
    assert.equal(summary.tone, "success");
    assert.equal(summary.statusLabel, "Normal");
  });

  it("enforces <100% Normal, 100%–149.9% Encumbered, >=150% Overloaded, and max <= 0 guards", () => {
    const bag = [
      { storage_location_id: 1, weight: 0, carrying: true, is_fixed_weight: false },
    ];
    const at = (weight: number, max = 100, quantity = 1) =>
      summarizeEncumbrance([{ storage_location_id: 1, weight, quantity }], bag, max);

    assert.equal(at(99.5).tone, "success");
    assert.equal(at(100).tone, "warning");
    assert.equal(at(149.9).tone, "warning");
    assert.equal(at(150).tone, "error");
    assert.equal(at(150).ratio, 1);
    assert.equal(at(0.1, 0.3, 3).tone, "warning");

    assert.equal(summarizeEncumbrance([], bag, 0).tone, "success");
    assert.equal(at(1, 0).tone, "error");
    assert.equal(at(1, 0).percent, 100);
  });
});
