import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ItemTemplate, Tag } from "@/db/schema";
import {
  getTemplateMatchStatus,
  normalizeTemplateTagNames,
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
  rarity: "Common",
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
      rarity: "Common" as const,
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
});
