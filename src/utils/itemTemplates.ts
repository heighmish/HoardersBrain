import type { ItemTemplate, Tag } from "@/db/schema";
import { formatWeight } from "@/utils/encumbrance";

const NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: "base" });

export const normalizeTemplateTagNames = (
  names: readonly string[],
): string[] => {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push(trimmed);
  }

  return normalized;
};

export const resolveTemplateTagIds = (
  defaultTags: readonly string[],
  availableTags: readonly Tag[],
): number[] => {
  const idByLowerName = new Map<string, number>();
  // Character-scoped tags take precedence over global tags of the same name.
  for (const tag of availableTags) {
    if (tag.character_id === null) {
      continue;
    }
    const key = tag.name.trim().toLowerCase();
    if (!idByLowerName.has(key)) {
      idByLowerName.set(key, tag.tag_id);
    }
  }
  for (const tag of availableTags) {
    if (tag.character_id !== null) {
      continue;
    }
    const key = tag.name.trim().toLowerCase();
    if (!idByLowerName.has(key)) {
      idByLowerName.set(key, tag.tag_id);
    }
  }

  const tagIds: number[] = [];
  const seenIds = new Set<number>();
  for (const name of defaultTags) {
    const tagId = idByLowerName.get(name.trim().toLowerCase());
    if (tagId === undefined || seenIds.has(tagId)) {
      continue;
    }
    seenIds.add(tagId);
    tagIds.push(tagId);
  }

  return tagIds;
};

export const findTemplateByName = (
  templates: readonly ItemTemplate[],
  name: string,
): ItemTemplate | undefined => {
  const needle = name.trim().toLowerCase();
  if (needle.length === 0) {
    return undefined;
  }
  return templates.find(
    (template) => template.name.trim().toLowerCase() === needle,
  );
};

export const filterItemTemplates = (
  templates: readonly ItemTemplate[],
  query: string,
): ItemTemplate[] => {
  const needle = query.trim().toLowerCase();

  const matches = templates.filter((template) => {
    if (needle.length === 0) {
      return true;
    }
    return (
      template.name.toLowerCase().includes(needle) ||
      (template.description ?? "").toLowerCase().includes(needle) ||
      template.rarity.toLowerCase().includes(needle) ||
      template.default_tags.some((tag) => tag.toLowerCase().includes(needle))
    );
  });

  return matches.sort((a, b) => NAME_COLLATOR.compare(a.name, b.name));
};

export const formatTemplateMetadata = (
  template: Pick<ItemTemplate, "weight" | "value" | "value_currency">,
  options?: { showWeight?: boolean },
): string => {
  const parts: string[] = [];

  if (options?.showWeight !== false) {
    parts.push(formatWeight(template.weight));
  }

  if (template.value !== null && template.value_currency !== null) {
    parts.push(`${template.value} ${template.value_currency}`);
  }

  return parts.join(" · ");
};
