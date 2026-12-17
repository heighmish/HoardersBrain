import type { ResolvedThemeMode, ThemeColors } from "@/constants/theme";

export const MAX_RARITY_NAME_LENGTH = 16;

export const RARITY_COLOR_KEYS = [
  "emerald",
  "sapphire",
  "amethyst",
  "slate",
  "amber",
  "crimson",
  "gold",
  "teal",
  "rose",
  "neutral",
] as const;

export type RarityColorKey = (typeof RARITY_COLOR_KEYS)[number];

export const RARITY_SWATCHES: readonly {
  key: RarityColorKey;
  label: string;
}[] = [
  { key: "emerald", label: "Emerald" },
  { key: "sapphire", label: "Sapphire" },
  { key: "amethyst", label: "Amethyst" },
  { key: "slate", label: "Slate" },
  { key: "amber", label: "Amber" },
  { key: "crimson", label: "Crimson" },
  { key: "gold", label: "Gold" },
  { key: "teal", label: "Teal" },
  { key: "rose", label: "Rose" },
  { key: "neutral", label: "Neutral" },
];

export type RarityToken = {
  color: string;
  textColor: string;
};

type StaticRarityColorKey = Exclude<RarityColorKey, "neutral">;

// WCAG-verified fill/text pairs; "neutral" follows the active theme instead.
const rarityTokensByMode: Record<
  ResolvedThemeMode,
  Record<StaticRarityColorKey, RarityToken>
> = {
  light: {
    emerald: { color: "#2E7D32", textColor: "#FFFFFF" },
    sapphire: { color: "#1565C0", textColor: "#FFFFFF" },
    amethyst: { color: "#7B1FA2", textColor: "#FFFFFF" },
    slate: { color: "#546E7A", textColor: "#FFFFFF" },
    amber: { color: "#EF6C00", textColor: "#1B1B24" },
    crimson: { color: "#C62828", textColor: "#FFFFFF" },
    gold: { color: "#946800", textColor: "#FFFFFF" },
    teal: { color: "#00695C", textColor: "#FFFFFF" },
    rose: { color: "#AD1457", textColor: "#FFFFFF" },
  },
  dark: {
    emerald: { color: "#66BB6A", textColor: "#1B1B24" },
    sapphire: { color: "#64B5F6", textColor: "#1B1B24" },
    amethyst: { color: "#CE93D8", textColor: "#1B1B24" },
    slate: { color: "#90A4AE", textColor: "#1B1B24" },
    amber: { color: "#FFA726", textColor: "#1B1B24" },
    crimson: { color: "#E57373", textColor: "#1B1B24" },
    gold: { color: "#FFD54F", textColor: "#1B1B24" },
    teal: { color: "#4DB6AC", textColor: "#1B1B24" },
    rose: { color: "#F48FB1", textColor: "#1B1B24" },
  },
};

/** Tiers seeded for every new character. */
export const DEFAULT_RARITY_DEFINITIONS: readonly {
  name: string;
  color: RarityColorKey;
  sort_order: number;
}[] = [
  { name: "Common", color: "emerald", sort_order: 0 },
  { name: "Uncommon", color: "sapphire", sort_order: 1 },
  { name: "Rare", color: "amethyst", sort_order: 2 },
  { name: "Very Rare", color: "slate", sort_order: 3 },
  { name: "Legendary", color: "amber", sort_order: 4 },
];

const RARITY_COLOR_KEY_SET: ReadonlySet<string> = new Set(RARITY_COLOR_KEYS);

export const isRarityColorKey = (value: string): value is RarityColorKey =>
  RARITY_COLOR_KEY_SET.has(value);

export const resolveRarityToken = (
  colorKey: string,
  mode: ResolvedThemeMode,
  themeColors: Pick<ThemeColors, "textMuted" | "surface">,
): RarityToken => {
  if (isRarityColorKey(colorKey) && colorKey !== "neutral") {
    return rarityTokensByMode[mode][colorKey];
  }
  return { color: themeColors.textMuted, textColor: themeColors.surface };
};
