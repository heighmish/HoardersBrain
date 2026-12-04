import type { ItemTemplate, Tag } from "@/db/schema";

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
