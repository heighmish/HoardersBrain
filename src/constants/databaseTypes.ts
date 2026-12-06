export const RarityArray = [
  "Common",
  "Uncommon",
  "Rare",
  "Very Rare",
  "Legendary",
] as const;

export type Rarity = (typeof RarityArray)[number];
