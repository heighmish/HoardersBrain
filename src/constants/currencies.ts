/** Default coin set seeded for every character (unit_value = copper pieces per coin). */
export const DEFAULT_CURRENCY_DEFINITIONS = [
  {
    name: "Platinum",
    abbreviation: "pp",
    unit_value: 1000,
    sort_order: 0,
    is_primary: false,
    is_exchangeable: true,
  },
  {
    name: "Gold",
    abbreviation: "gp",
    unit_value: 100,
    sort_order: 1,
    is_primary: true,
    is_exchangeable: true,
  },
  {
    name: "Silver",
    abbreviation: "sp",
    unit_value: 10,
    sort_order: 2,
    is_primary: false,
    is_exchangeable: true,
  },
  {
    name: "Copper",
    abbreviation: "cp",
    unit_value: 1,
    sort_order: 3,
    is_primary: false,
    is_exchangeable: true,
  },
] as const;
