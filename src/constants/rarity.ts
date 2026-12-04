import { Rarity } from "@/constants/databaseTypes";
import { ResolvedThemeMode } from "@/constants/theme";

export type RarityToken = {
  color: string;
  textColor: string;
};

export const rarityTokensByMode: Record<
  ResolvedThemeMode,
  Record<Rarity, RarityToken>
> = {
  light: {
    Common: { color: "#2E7D32", textColor: "#FFFFFF" },
    Uncommon: { color: "#1565C0", textColor: "#FFFFFF" },
    Rare: { color: "#7B1FA2", textColor: "#FFFFFF" },
    "Very Rare": { color: "#546E7A", textColor: "#FFFFFF" },
    Legendary: { color: "#EF6C00", textColor: "#1B1B24" },
  },
  dark: {
    Common: { color: "#66BB6A", textColor: "#1B1B24" },
    Uncommon: { color: "#64B5F6", textColor: "#1B1B24" },
    Rare: { color: "#CE93D8", textColor: "#1B1B24" },
    "Very Rare": { color: "#90A4AE", textColor: "#1B1B24" },
    Legendary: { color: "#FFA726", textColor: "#1B1B24" },
  },
};

export const getRarityToken = (
  rarity: Rarity,
  mode: ResolvedThemeMode,
): RarityToken => rarityTokensByMode[mode][rarity];

export const getRarityColor = (
  rarity: Rarity,
  mode: ResolvedThemeMode,
): string => rarityTokensByMode[mode][rarity].color;

export const rarityColors: Record<Rarity, string> = {
  Common: rarityTokensByMode.light.Common.color,
  Uncommon: rarityTokensByMode.light.Uncommon.color,
  Rare: rarityTokensByMode.light.Rare.color,
  "Very Rare": rarityTokensByMode.light["Very Rare"].color,
  Legendary: rarityTokensByMode.light.Legendary.color,
};
