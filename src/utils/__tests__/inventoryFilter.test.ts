import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Tag } from "@/db/schema";
import { itemMatchesFilter } from "@/utils/inventoryFilter";

const makeTag = (
  tag_id: number,
  name: string,
  opts?: { parent_tag_id?: number; is_usable?: boolean },
): Tag => ({
  tag_id,
  character_id: null,
  name,
  parent_tag_id: opts?.parent_tag_id ?? null,
  is_usable: opts?.is_usable ?? false,
  sort_order: 0,
  deleted_at: null,
});

const GEAR = makeTag(1, "Gear");
const POTION = makeTag(2, "Potion", { parent_tag_id: 1, is_usable: true });
const MAGIC = makeTag(3, "Magic");
const TAG_BY_ID = new Map<number, Tag>([
  [GEAR.tag_id, GEAR],
  [POTION.tag_id, POTION],
  [MAGIC.tag_id, MAGIC],
]);

describe("itemMatchesFilter", () => {
  const draught = { name: "Draught", description: null };
  const torch = { name: "Torch", description: null };

  it("enforces AND tag semantics with parent-tag inheritance and synthetic 'usable' filter", () => {
    assert.equal(
      itemMatchesFilter(draught, [POTION, MAGIC], TAG_BY_ID, {
        query: "",
        tagFilters: [GEAR.tag_id, MAGIC.tag_id, "usable"],
      }),
      true,
    );
    assert.equal(
      itemMatchesFilter(draught, [POTION], TAG_BY_ID, {
        query: "",
        tagFilters: [GEAR.tag_id, MAGIC.tag_id],
      }),
      false,
    );
    assert.equal(
      itemMatchesFilter(torch, [GEAR], TAG_BY_ID, {
        query: "",
        tagFilters: ["usable"],
      }),
      false,
    );
  });

  it("matches parent tag names via tagById and gates the 'usable' keyword by minimum length", () => {
    // Parent tag name match
    assert.equal(
      itemMatchesFilter(draught, [POTION], TAG_BY_ID, {
        query: "gear",
        tagFilters: [],
      }),
      true,
    );

    // Synthetic 'usable' keyword requires >=4 chars
    assert.equal(
      itemMatchesFilter(torch, [POTION], TAG_BY_ID, { query: "usa", tagFilters: [] }),
      false,
    );
    assert.equal(
      itemMatchesFilter(torch, [POTION], TAG_BY_ID, { query: "usab", tagFilters: [] }),
      true,
    );
  });

  it("matches rarity names: exact for 1-2 char queries, substring from 3 chars, never when null", () => {
    const gem = { name: "Opal", description: null };
    const query = (q: string, rarityName: string | null) =>
      itemMatchesFilter(gem, [], TAG_BY_ID, { query: q, tagFilters: [] }, rarityName);

    assert.equal(query("rar", null), false);
    assert.equal(query("ra", "Very Rare"), false);
    assert.equal(query("rar", "Very Rare"), true);
    assert.equal(query("  VERY rare ", "Very Rare"), true);
    assert.equal(query("com", "Common"), true);
    // A 1-2 char query only matches a tier with exactly that name.
    assert.equal(query("S", "S"), true);
    assert.equal(query("s", "S"), true);
    assert.equal(query("s", "Sapphire"), false);
    assert.equal(query("ss", "S"), false);
  });
});
