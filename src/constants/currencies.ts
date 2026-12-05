/** 5e coin set seeded for every character (value relative to 1 gp). */
export const DEFAULT_CURRENCY_DEFINITIONS = [
  { name: "Platinum", abbreviation: "pp", value_in_gold: 10, sort_order: 0 },
  { name: "Gold", abbreviation: "gp", value_in_gold: 1, sort_order: 1 },
  { name: "Silver", abbreviation: "sp", value_in_gold: 0.1, sort_order: 2 },
  { name: "Copper", abbreviation: "cp", value_in_gold: 0.01, sort_order: 3 },
] as const;
