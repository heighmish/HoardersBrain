import type { EncumbranceTone } from "@/db/schema";
import { formatDecimal, PositiveInt } from "@/utils/numbers";

export interface EncumbranceBandLike {
  label: string;
  threshold_ratio: number;
  tone: EncumbranceTone;
}

export interface NormalizedEncumbranceBand extends EncumbranceBandLike {
  sort_order: number;
}

const BASE_DEFAULT_BAND: NormalizedEncumbranceBand = {
  label: "Normal",
  threshold_ratio: 0,
  tone: "success",
  sort_order: 0,
};

export const DEFAULT_ENCUMBRANCE_BANDS: readonly NormalizedEncumbranceBand[] = [
  BASE_DEFAULT_BAND,
  { label: "Encumbered", threshold_ratio: 1, tone: "warning", sort_order: 1 },
  { label: "Overloaded", threshold_ratio: 1.5, tone: "error", sort_order: 2 },
];

export const ENCUMBRANCE_TONE_OPTIONS: readonly {
  value: EncumbranceTone;
  label: string;
}[] = [
  { value: "success", label: "Safe" },
  { value: "warning", label: "Warning" },
  { value: "error", label: "Danger" },
  { value: "accent", label: "Accent" },
];

export const MAX_ENCUMBRANCE_BANDS = 6;

const VALID_ENCUMBRANCE_TONES = new Set<EncumbranceTone>([
  "success",
  "warning",
  "error",
  "accent",
]);

const THRESHOLD_DUPLICATE_EPSILON = 1e-6;
const WEIGHT_EPSILON = 1e-9;

export const deriveMaxEncumbranceFromStat = (
  statValue: number,
  multiplier: number,
): PositiveInt | null => {
  if (
    !Number.isFinite(statValue) ||
    statValue <= 0 ||
    !Number.isFinite(multiplier) ||
    multiplier <= 0
  ) {
    return null;
  }
  const derived = Math.round(statValue * multiplier);
  if (!Number.isSafeInteger(derived) || derived < 1) {
    return null;
  }
  return derived as PositiveInt;
};

interface ResolvedEncumbranceBand {
  label: string;
  tone: EncumbranceTone;
  thresholdRatio: number;
  isBaseBand: boolean;
}

const resolveEncumbranceBand = (
  carrying: number,
  maxEncumbrance: number,
  bands?: readonly EncumbranceBandLike[],
): ResolvedEncumbranceBand => {
  const source =
    bands !== undefined && bands.length > 0 ? bands : DEFAULT_ENCUMBRANCE_BANDS;
  const sorted = [...source].sort(
    (a, b) => a.threshold_ratio - b.threshold_ratio,
  );
  const firstBand = sorted[0] ?? BASE_DEFAULT_BAND;

  let matchedIndex = 0;
  if (maxEncumbrance <= 0) {
    matchedIndex = carrying > 0 ? sorted.length - 1 : 0;
  } else {
    const clampedCarrying = Math.max(0, carrying);
    for (let i = 0; i < sorted.length; i += 1) {
      const candidate = sorted[i];
      if (
        candidate !== undefined &&
        clampedCarrying + WEIGHT_EPSILON >=
          candidate.threshold_ratio * maxEncumbrance
      ) {
        matchedIndex = i;
      } else {
        break;
      }
    }
  }

  const matched = sorted[matchedIndex] ?? firstBand;
  return {
    label: matched.label,
    tone: matched.tone,
    thresholdRatio: matched.threshold_ratio,
    isBaseBand: matchedIndex === 0,
  };
};

type EncumbranceBandsValidationResult =
  | { ok: true; bands: NormalizedEncumbranceBand[] }
  | { ok: false; error: string };

export const validateEncumbranceBands = (
  drafts: readonly EncumbranceBandLike[],
): EncumbranceBandsValidationResult => {
  if (drafts.length === 0) {
    return { ok: false, error: "At least one encumbrance band is required." };
  }
  if (drafts.length > MAX_ENCUMBRANCE_BANDS) {
    return {
      ok: false,
      error: `At most ${MAX_ENCUMBRANCE_BANDS} encumbrance bands are allowed.`,
    };
  }

  const cleaned: EncumbranceBandLike[] = [];
  for (const draft of drafts) {
    const label = draft.label.trim();
    if (label.length === 0) {
      return { ok: false, error: "Every band needs a label." };
    }
    if (!Number.isFinite(draft.threshold_ratio) || draft.threshold_ratio < 0) {
      return { ok: false, error: "Band thresholds must be 0 or greater." };
    }
    if (!VALID_ENCUMBRANCE_TONES.has(draft.tone)) {
      return { ok: false, error: "Select a valid band tone." };
    }
    cleaned.push({
      label,
      threshold_ratio: draft.threshold_ratio,
      tone: draft.tone,
    });
  }

  cleaned.sort((a, b) => a.threshold_ratio - b.threshold_ratio);

  const first = cleaned[0];
  if (first === undefined || first.threshold_ratio !== 0) {
    return { ok: false, error: "One band must start at 0%." };
  }

  for (let i = 1; i < cleaned.length; i += 1) {
    const prev = cleaned[i - 1];
    const current = cleaned[i];
    if (
      prev !== undefined &&
      current !== undefined &&
      Math.abs(current.threshold_ratio - prev.threshold_ratio) <
        THRESHOLD_DUPLICATE_EPSILON
    ) {
      return { ok: false, error: "Band thresholds must be unique." };
    }
  }

  return {
    ok: true,
    bands: cleaned.map((band, index) => ({
      ...band,
      sort_order: index,
    })),
  };
};

export const formatWeight = (value: number): string => formatDecimal(value);

export interface ContainerCapacitySummary {
  used: number;
  limit: number;
  usedFormatted: string;
  limitFormatted: string;
  isOverLimit: boolean;
}

export const summarizeContainerCapacity = (
  contentsWeight: number,
  maxCapacity: number | null,
): ContainerCapacitySummary | null => {
  if (
    maxCapacity === null ||
    !Number.isFinite(maxCapacity) ||
    maxCapacity <= 0
  ) {
    return null;
  }
  const used = Math.max(0, contentsWeight);
  return {
    used,
    limit: maxCapacity,
    usedFormatted: formatWeight(used),
    limitFormatted: formatWeight(maxCapacity),
    isOverLimit: used > maxCapacity + WEIGHT_EPSILON,
  };
};

const rawEncumbranceRatio = (
  carrying: number,
  maxEncumbrance: number,
): number => {
  if (maxEncumbrance <= 0) {
    return carrying > 0 ? 1 : 0;
  }
  return Math.max(0, carrying) / maxEncumbrance;
};

const calculateEncumbrancePercent = (
  carrying: number,
  maxEncumbrance: number,
): number => Math.round(rawEncumbranceRatio(carrying, maxEncumbrance) * 100);

const calculateEncumbranceFillRatio = (
  carrying: number,
  maxEncumbrance: number,
): number => Math.min(1, rawEncumbranceRatio(carrying, maxEncumbrance));

interface EncumbranceItemLike {
  storage_location_id: number;
  weight: number;
  quantity: number;
}

interface EncumbranceContainerLike {
  storage_location_id: number;
  weight: number;
  carrying: boolean;
  is_fixed_weight: boolean;
}

const sumCarriedWeight = (
  items: readonly EncumbranceItemLike[],
  containers: readonly EncumbranceContainerLike[],
): number => {
  const containerById = new Map<number, EncumbranceContainerLike>(
    containers.map((container) => [container.storage_location_id, container]),
  );
  const carriedItemsWeight = items.reduce((total, item) => {
    const storage = containerById.get(item.storage_location_id);
    if (storage === undefined || !storage.carrying || storage.is_fixed_weight) {
      return total;
    }
    return total + item.weight * item.quantity;
  }, 0);
  const containerWeight = containers.reduce(
    (total, container) =>
      container.carrying ? total + container.weight : total,
    0,
  );
  return carriedItemsWeight + containerWeight;
};

export interface EncumbranceSummary {
  carried: number;
  carriedFormatted: string;
  max: number;
  percent: number;
  ratio: number;
  tone: EncumbranceTone;
  statusLabel: string;
  isBaseBand: boolean;
}

export const summarizeEncumbrance = (
  items: readonly EncumbranceItemLike[],
  containers: readonly EncumbranceContainerLike[],
  maxEncumbrance: number,
  bands?: readonly EncumbranceBandLike[],
): EncumbranceSummary => {
  const carried = sumCarriedWeight(items, containers);
  const resolved = resolveEncumbranceBand(carried, maxEncumbrance, bands);
  return {
    carried,
    carriedFormatted: formatWeight(carried),
    max: maxEncumbrance,
    percent: calculateEncumbrancePercent(carried, maxEncumbrance),
    ratio: calculateEncumbranceFillRatio(carried, maxEncumbrance),
    tone: resolved.tone,
    statusLabel: resolved.label,
    isBaseBand: resolved.isBaseBand,
  };
};
