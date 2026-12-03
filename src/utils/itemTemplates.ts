import type { Rarity } from "@/constants/databaseTypes";
import type { ItemTemplateInput } from "@/db/repositories/itemTemplates";
import type { ItemTemplate, Tag } from "@/db/schema";
import type { CoinDenomination } from "@/utils/currency";
import { formatWeight } from "@/utils/encumbrance";
import type { NonNegativeNumber } from "@/utils/numbers";
import { parseOptionalNonNegative } from "@/utils/numbers";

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

export const formatValueSummary = (
  valueText: string,
  currency: CoinDenomination,
): string =>
  valueText.trim().length > 0 ? `${valueText.trim()} ${currency}` : "Add";

/** Case-insensitive, order-independent comparison of normalized tag names. */
export const sameTagNames = (
  a: readonly string[],
  b: readonly string[],
): boolean => {
  const left = normalizeTemplateTagNames(a)
    .map((name) => name.toLowerCase())
    .sort();
  const right = normalizeTemplateTagNames(b)
    .map((name) => name.toLowerCase())
    .sort();

  return (
    left.length === right.length &&
    left.every((name, index) => name === right[index])
  );
};

export interface TemplateDraft {
  name: string;
  description: string;
  weightText: string;
  rarity: Rarity;
  valueText: string;
  valueCurrency: CoinDenomination;
  tagNames: string[];
}

export const createTemplateDraft = (
  template: ItemTemplate | null,
): TemplateDraft =>
  template === null
    ? {
        name: "",
        description: "",
        weightText: "1",
        rarity: "Common",
        valueText: "",
        valueCurrency: "gp",
        tagNames: [],
      }
    : {
        name: template.name,
        description: template.description ?? "",
        weightText: String(template.weight),
        rarity: template.rarity,
        valueText: template.value === null ? "" : String(template.value),
        valueCurrency: template.value_currency ?? "gp",
        tagNames: normalizeTemplateTagNames(template.default_tags),
      };

const normalizeDraftDescription = (description: string): string | null => {
  const trimmed = description.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const parseTemplateDraft = (
  draft: TemplateDraft,
): { ok: true; value: ItemTemplateInput } | { ok: false; error: string } => {
  const name = draft.name.trim();
  if (name.length === 0) {
    return { ok: false, error: "Enter a template name." };
  }

  const weight = parseOptionalNonNegative(draft.weightText);
  if (weight === null) {
    return { ok: false, error: "Weight must be zero or more." };
  }

  const value = parseOptionalNonNegative(draft.valueText);
  if (value === null && draft.valueText.trim().length > 0) {
    return { ok: false, error: "Value must be zero or more." };
  }

  return {
    ok: true,
    value: {
      name,
      description: normalizeDraftDescription(draft.description),
      weight,
      rarity: draft.rarity,
      value,
      value_currency: value === null ? null : draft.valueCurrency,
      default_tags: normalizeTemplateTagNames(draft.tagNames),
    },
  };
};

export const templateMatchesDraft = (
  template: ItemTemplate | undefined,
  draft: {
    name: string;
    description: string;
    weight: NonNegativeNumber | null;
    rarity: Rarity;
    value: NonNegativeNumber | null;
    valueCurrency: CoinDenomination;
    tagNames: readonly string[];
  },
  options?: { compareWeight?: boolean },
): boolean => {
  if (template === undefined) {
    return false;
  }
  if (template.name.trim() !== draft.name.trim()) {
    return false;
  }
  if ((template.description?.trim() ?? "") !== draft.description.trim()) {
    return false;
  }
  if (template.rarity !== draft.rarity) {
    return false;
  }
  if (template.value !== draft.value) {
    return false;
  }
  const templateCurrency =
    template.value === null ? null : template.value_currency;
  const draftCurrency = draft.value === null ? null : draft.valueCurrency;
  if (templateCurrency !== draftCurrency) {
    return false;
  }
  if (!sameTagNames(template.default_tags, draft.tagNames)) {
    return false;
  }
  if (options?.compareWeight !== false) {
    if (draft.weight === null || template.weight !== draft.weight) {
      return false;
    }
  }
  return true;
};
