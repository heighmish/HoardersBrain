import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countRarityUsage,
  indexRaritiesByLowerName,
  reorderRarityIds,
  resolveTemplateRarity,
  validateRarityInput,
} from "@/utils/rarity";

const EXISTING = [
  { rarity_id: 1, name: "Common" },
  { rarity_id: 2, name: "Very Rare" },
  { rarity_id: 3, name: "Épique" },
];

describe("validateRarityInput", () => {
  it("trims the name and accepts a known color key", () => {
    assert.deepEqual(
      validateRarityInput(EXISTING, null, { name: "  Mythic ", color: "crimson" }),
      { ok: true, name: "Mythic", color: "crimson" },
    );
    assert.deepEqual(
      validateRarityInput([], null, { name: "Plain", color: "neutral" }),
      { ok: true, name: "Plain", color: "neutral" },
    );
  });

  it("rejects blank and whitespace-only names", () => {
    for (const name of ["", "   ", "\t\n"]) {
      assert.deepEqual(
        validateRarityInput(EXISTING, null, { name, color: "emerald" }),
        { ok: false, error: { code: "name_required" } },
      );
    }
  });

  it("allows 16 characters after trimming and rejects 17", () => {
    const sixteen = "A".repeat(16);
    assert.deepEqual(
      validateRarityInput(EXISTING, null, { name: ` ${sixteen} `, color: "gold" }),
      { ok: true, name: sixteen, color: "gold" },
    );
    assert.deepEqual(
      validateRarityInput(EXISTING, null, { name: "A".repeat(17), color: "gold" }),
      { ok: false, error: { code: "name_too_long" } },
    );
  });

  it("rejects case-insensitive duplicates, including accented names", () => {
    for (const name of ["common", "VERY RARE", " very rare ", "épique", "ÉPIQUE"]) {
      assert.deepEqual(
        validateRarityInput(EXISTING, null, { name, color: "teal" }),
        { ok: false, error: { code: "name_taken" } },
        name,
      );
    }
  });

  it("allows a case-only rename of the tier being edited but not a collision with another", () => {
    assert.deepEqual(
      validateRarityInput(EXISTING, 2, { name: "very rare", color: "slate" }),
      { ok: true, name: "very rare", color: "slate" },
    );
    assert.deepEqual(
      validateRarityInput(EXISTING, 3, { name: "épique", color: "rose" }),
      { ok: true, name: "épique", color: "rose" },
    );
    assert.deepEqual(
      validateRarityInput(EXISTING, 2, { name: "COMMON", color: "slate" }),
      { ok: false, error: { code: "name_taken" } },
    );
  });

  it("rejects unknown and wrongly-cased color keys", () => {
    for (const color of ["", "purple", "Emerald", "#2E7D32"]) {
      assert.deepEqual(
        validateRarityInput(EXISTING, null, { name: "Mythic", color }),
        { ok: false, error: { code: "color_invalid" } },
        color,
      );
    }
  });
});

describe("reorderRarityIds", () => {
  const ids = [10, 20, 30, 40];

  it("moves an id forward and backward without mutating the input", () => {
    assert.deepEqual(reorderRarityIds(ids, 0, 2), [20, 30, 10, 40]);
    assert.deepEqual(reorderRarityIds(ids, 3, 0), [40, 10, 20, 30]);
    assert.deepEqual(reorderRarityIds(ids, 1, 2), [10, 30, 20, 40]);
    assert.deepEqual(ids, [10, 20, 30, 40]);
  });

  it("clamps an out-of-range destination", () => {
    assert.deepEqual(reorderRarityIds(ids, 1, 99), [10, 30, 40, 20]);
    assert.deepEqual(reorderRarityIds(ids, 2, -5), [30, 10, 20, 40]);
  });

  it("returns the same reference on no-op moves and invalid sources", () => {
    assert.equal(reorderRarityIds(ids, 2, 2), ids);
    assert.equal(reorderRarityIds(ids, 3, 10), ids);
    assert.equal(reorderRarityIds(ids, 0, -1), ids);
    assert.equal(reorderRarityIds(ids, -1, 0), ids);
    assert.equal(reorderRarityIds(ids, 4, 0), ids);
    assert.equal(reorderRarityIds(ids, 1.5, 0), ids);
    const empty: number[] = [];
    assert.equal(reorderRarityIds(empty, 0, 0), empty);
  });
});

describe("resolveTemplateRarity", () => {
  const byLowerName = indexRaritiesByLowerName([
    { rarity_id: 1, name: "Uncommon" },
    { rarity_id: 2, name: " Very Rare " },
    { rarity_id: 3, name: "Épique" },
    { rarity_id: 4, name: "uncommon" },
  ]);

  it("matches trimmed names case-insensitively, first tier winning", () => {
    assert.equal(resolveTemplateRarity("  UNCOMMON ", byLowerName)?.rarity_id, 1);
    assert.equal(resolveTemplateRarity("very rare", byLowerName)?.rarity_id, 2);
    assert.equal(resolveTemplateRarity("épique", byLowerName)?.rarity_id, 3);
  });

  it("returns null for null, blank, and unmatched names", () => {
    assert.equal(resolveTemplateRarity(null, byLowerName), null);
    assert.equal(resolveTemplateRarity("", byLowerName), null);
    assert.equal(resolveTemplateRarity("   ", byLowerName), null);
    assert.equal(resolveTemplateRarity("Legendary", byLowerName), null);
  });
});

describe("countRarityUsage", () => {
  const containers = [
    { storage_location_id: 1, rarity_id: 7 },
    { storage_location_id: 2, rarity_id: null },
    { storage_location_id: 3, rarity_id: 7 },
  ];
  const items = [
    { storage_location_id: 1, rarity_id: 7 },
    { storage_location_id: 2, rarity_id: 7 },
    { storage_location_id: 2, rarity_id: 8 },
    { storage_location_id: 3, rarity_id: null },
    // Container 9 is soft-deleted (absent from the active list).
    { storage_location_id: 9, rarity_id: 7 },
  ];

  it("counts active containers and items in active containers", () => {
    assert.deepEqual(countRarityUsage(7, items, containers), {
      itemCount: 2,
      containerCount: 2,
    });
    assert.deepEqual(countRarityUsage(8, items, containers), {
      itemCount: 1,
      containerCount: 0,
    });
  });

  it("returns zero counts for an unused tier or empty inputs", () => {
    assert.deepEqual(countRarityUsage(99, items, containers), {
      itemCount: 0,
      containerCount: 0,
    });
    assert.deepEqual(countRarityUsage(7, [], []), {
      itemCount: 0,
      containerCount: 0,
    });
  });
});
