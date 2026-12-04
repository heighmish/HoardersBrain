import type { Rarity } from "@/constants/databaseTypes";
import type { ItemTemplate, Tag } from "@/db/schema";
import type { CoinDenomination } from "@/utils/currency";

/** Trims names, drops blanks and dedupes case-insensitively (first wins). */
export const normalizeTemplateTagNames = (
  names: readonly string[],
): string[] => {
  const seen = new Set<string>();
  return names.flatMap((name) => {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) return [];
    seen.add(key);
    return [trimmed];
  });
};

export const resolveTemplateTagIds = (
  defaultTags: readonly string[],
  availableTags: readonly Tag[],
): number[] => {
  const idByLowerName = new Map<string, number>();
  // Character-scoped tags overwrite global tags of the same name.
  for (const tag of availableTags) {
    const key = tag.name.trim().toLowerCase();
    if (!idByLowerName.has(key) || tag.character_id !== null)
      idByLowerName.set(key, tag.tag_id);
  }
  const ids = defaultTags.flatMap((name) => {
    const tagId = idByLowerName.get(name.trim().toLowerCase());
    return tagId === undefined ? [] : [tagId];
  });
  return [...new Set(ids)];
};

/** Case-insensitive name/description/rarity/tag match; order comes from SQL. */
export const filterItemTemplates = (
  templates: readonly ItemTemplate[],
  query: string,
): ItemTemplate[] => {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return [...templates];
  return templates.filter(
    (template) =>
      template.name.toLowerCase().includes(needle) ||
      (template.description ?? "").toLowerCase().includes(needle) ||
      template.rarity.toLowerCase().includes(needle) ||
      template.default_tags.some((tag) => tag.toLowerCase().includes(needle)),
  );
};

const normalizeName = (name: string): string => name.trim().toLowerCase();

const normalizedTagSet = (names: readonly string[]): string[] =>
  [
    ...new Set(
      names.flatMap((name) => {
        const normalized = normalizeName(name);
        return normalized.length === 0 ? [] : [normalized];
      }),
    ),
  ].sort();

const tagSetsEqual = (left: readonly string[], right: readonly string[]) => {
  const leftTags = normalizedTagSet(left);
  const rightTags = normalizedTagSet(right);
  return (
    leftTags.length === rightTags.length &&
    leftTags.every((tag, index) => tag === rightTags[index])
  );
};

/** Finds the template matching `name` case-insensitively, mirroring `uq_item_templates_name`. */
export const findItemTemplateByName = (
  templates: readonly ItemTemplate[],
  name: string,
): ItemTemplate | undefined => {
  const normalized = normalizeName(name);
  if (normalized.length === 0) return undefined;
  return templates.find(
    (template) => normalizeName(template.name) === normalized,
  );
};

/**
 * Returns template tags unavailable to this character so updating a shared
 * template preserves another character's private tags.
 */
export const preserveUnavailableTemplateTags = (
  templateTags: readonly string[],
  availableTags: readonly Tag[],
): string[] => {
  const availableLower = new Set(
    availableTags.map((tag) => normalizeName(tag.name)),
  );
  return templateTags.filter(
    (name) => !availableLower.has(normalizeName(name)),
  );
};

export type TemplateMatchStatus = "none" | "synced" | "modified";

export interface TemplateDraft {
  description: string | null;
  weight: number;
  rarity: Rarity;
  value: number | null;
  value_currency: CoinDenomination | null;
  tagNames: readonly string[];
}

/**
 * Compares a draft against its matching template. Pass `availableTags` so
 * another character's private template tags are ignored rather than reported
 * as a modification.
 */
export const getTemplateMatchStatus = (
  template: ItemTemplate | undefined,
  draft: TemplateDraft,
  options?: { compareWeight?: boolean; availableTags?: readonly Tag[] },
): TemplateMatchStatus => {
  if (template === undefined) return "none";

  const availableLower =
    options?.availableTags === undefined
      ? null
      : new Set(options.availableTags.map((tag) => normalizeName(tag.name)));
  const templateTagNames =
    availableLower === null
      ? template.default_tags
      : template.default_tags.filter((name) =>
          availableLower.has(normalizeName(name)),
        );

  const descriptionMatches =
    (template.description?.trim() || null) ===
    (draft.description?.trim() || null);
  const weightMatches =
    options?.compareWeight === false || template.weight === draft.weight;
  const rarityMatches = template.rarity === draft.rarity;
  const valueMatches = (template.value ?? null) === (draft.value ?? null);
  const currencyMatches =
    draft.value === null ||
    (template.value_currency ?? null) === (draft.value_currency ?? null);
  const tagsMatch = tagSetsEqual(templateTagNames, draft.tagNames);

  return descriptionMatches &&
    weightMatches &&
    rarityMatches &&
    valueMatches &&
    currencyMatches &&
    tagsMatch
    ? "synced"
    : "modified";
};
