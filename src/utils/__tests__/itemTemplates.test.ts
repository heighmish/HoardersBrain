import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ItemTemplate, Tag } from "@/db/schema";
import {
  filterItemTemplates,
  getTemplateMatchStatus,
  normalizeTemplateTagNames,
  preserveUnavailableTemplateRarity,
  preserveUnavailableTemplateTags,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";

const makeTag = (tag_id: number, name: string, character_id: number | null = null): Tag => ({
  tag_id,
  character_id,
  name,
  parent_tag_id: null,
  is_usable: false,
  sort_order: 0,
  deleted_at: null,
});

const ROPE: ItemTemplate = {
  template_id: 1,
  name: "Hempen Rope",
  description: "50 feet of sturdy rope",
  weight: 10,
  rarity: null,
  value: 1,
  value_currency: "gp",
  default_tags: ["Tool", "SecretGuild"],
  updated_at: new Date(0),
};

describe("itemTemplates cross-character invariants", () => {
  it("dedupes tag names case-insensitively and prefers character-scoped tags over global ones", () => {
    assert.deepEqual(
      normalizeTemplateTagNames(["  Potion ", "", "potion", "Magic", "MAGIC"]),
      ["Potion", "Magic"],
    );
    const tags = [
      makeTag(1, "Potion", null),
      makeTag(10, "potion", 7),
      makeTag(2, "Magic", null),
    ];
    assert.deepEqual(
      resolveTemplateTagIds(["Potion", "MAGIC", "Unknown", "potion"], tags),
      [10, 2],
    );
    assert.deepEqual(
      preserveUnavailableTemplateTags(["Potion", "SecretGuild", "Magic"], ["potion", "magic"]),
      ["SecretGuild"],
    );
  });

  it("ignores another character's private tags and respects compareWeight in getTemplateMatchStatus", () => {
    const draft = {
      description: "  50 feet of sturdy rope ",
      weight: 99,
      rarity: null,
      value: 1,
      value_currency: "gp",
      tagNames: ["tool"],
    };
    const availableTags = [makeTag(1, "Tool")];

    assert.equal(getTemplateMatchStatus(undefined, draft), "none");
    assert.equal(getTemplateMatchStatus(ROPE, { ...draft, weight: 10 }), "modified");
    assert.equal(
      getTemplateMatchStatus(ROPE, draft, { compareWeight: false, availableTags }),
      "synced",
    );
    assert.equal(
      getTemplateMatchStatus(ROPE, draft, { compareWeight: true, availableTags }),
      "modified",
    );
  });

  it("compares nullable rarity names case-insensitively in getTemplateMatchStatus", () => {
    const draft = {
      description: ROPE.description,
      weight: ROPE.weight,
      rarity: null,
      value: ROPE.value,
      value_currency: ROPE.value_currency,
      tagNames: ROPE.default_tags,
    };
    const rareRope: ItemTemplate = { ...ROPE, rarity: "Very Rare" };

    assert.equal(getTemplateMatchStatus(ROPE, draft), "synced");
    assert.equal(getTemplateMatchStatus(ROPE, { ...draft, rarity: "Rare" }), "modified");
    assert.equal(getTemplateMatchStatus(rareRope, draft), "modified");
    assert.equal(
      getTemplateMatchStatus(rareRope, { ...draft, rarity: " very RARE " }),
      "synced",
    );
    // Unavailable template rarity is ignored when draft leaves rarity unset,
    // and preserved on upsert until explicitly replaced.
    assert.equal(
      getTemplateMatchStatus(rareRope, draft, {
        availableRarityNames: ["Common", "Rare"],
      }),
      "synced",
    );
    assert.equal(
      getTemplateMatchStatus(
        rareRope,
        { ...draft, rarity: "Rare" },
        { availableRarityNames: ["Common", "Rare"] },
      ),
      "modified",
    );
    assert.equal(
      preserveUnavailableTemplateRarity("Mythic", null, ["Common", "Rare"]),
      "Mythic",
    );
    assert.equal(
      preserveUnavailableTemplateRarity("Rare", null, ["Common", "Rare"]),
      null,
    );
    assert.equal(
      preserveUnavailableTemplateRarity("Mythic", "Rare", ["Common", "Rare"]),
      "Rare",
    );
  });

  it("filters templates by nullable rarity", () => {
    const gem: ItemTemplate = { ...ROPE, template_id: 2, name: "Opal", description: null, default_tags: [], rarity: "Legendary" };
    assert.deepEqual(
      filterItemTemplates([ROPE, gem], "legend").map((template) => template.name),
      ["Opal"],
    );
    assert.deepEqual(filterItemTemplates([ROPE, gem], "rope").map((template) => template.name), ["Hempen Rope"]);
  });
});
