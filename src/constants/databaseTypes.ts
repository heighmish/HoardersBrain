export const RarityArray = [
  "Common",
  "Uncommon",
  "Rare",
  "Very Rare",
  "Legendary",
] as const;

export type Rarity = (typeof RarityArray)[number];

export const EncumbranceToneArray = [
  "success",
  "warning",
  "error",
  "accent",
] as const;

export type EncumbranceTone = (typeof EncumbranceToneArray)[number];
