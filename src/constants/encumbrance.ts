import type { EncumbranceTone } from "@/constants/databaseTypes";

/** Default encumbrance bands seeded for every character. */
export const DEFAULT_ENCUMBRANCE_BANDS = [
  { label: "Normal", threshold_ratio: 0, tone: "success" },
  { label: "Encumbered", threshold_ratio: 1, tone: "warning" },
  { label: "Overloaded", threshold_ratio: 1.5, tone: "error" },
] as const satisfies readonly {
  label: string;
  threshold_ratio: number;
  tone: EncumbranceTone;
}[];
