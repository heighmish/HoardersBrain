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
  const draught = { name: "Draught", description: null, rarity: "Rare" as const };
  const torch = { name: "Torch", description: null, rarity: "Common" as const };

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

  it("matches parent tag names via tagById and gates rarity + 'usable' keywords by minimum length", () => {
    // Parent tag name match
    assert.equal(
      itemMatchesFilter(draught, [POTION], TAG_BY_ID, {
        query: "gear",
        tagFilters: [],
      }),
      true,
    );

    // Common requires >=4-char prefix; other rarities require >=3-char substring
    assert.equal(
      itemMatchesFilter(torch, [], TAG_BY_ID, { query: "com", tagFilters: [] }),
      false,
    );
    assert.equal(
      itemMatchesFilter(torch, [], TAG_BY_ID, { query: "mon", tagFilters: [] }),
      false,
    );
    assert.equal(
      itemMatchesFilter(torch, [], TAG_BY_ID, { query: "comm", tagFilters: [] }),
      true,
    );

    const gem = { name: "Opal", description: null, rarity: "Very Rare" as const };
    assert.equal(
      itemMatchesFilter(gem, [], TAG_BY_ID, { query: "ra", tagFilters: [] }),
      false,
    );
    assert.equal(
      itemMatchesFilter(gem, [], TAG_BY_ID, { query: "rar", tagFilters: [] }),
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
});
