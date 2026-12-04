import { PaletteSemantics, ThemeColors } from "@/constants/theme";

export type CustomPalette = { id: string; name: string } & PaletteSemantics;

export type ThemePreset = {
  id: string;
  name: string;
  light: ThemeColors;
  dark: ThemeColors;
};

export const themePresets = [
  {
    id: "mind-flayer",
    name: "Mind Flayer",
    light: {
      background: "#F6F5FB",
      surface: "#FFFFFF",
      text: "#282A36",
      textMuted: "#52608F",
      accent: "#9529E0",
      accentText: "#FFFFFF",
      accentSecondary: "#C32293",
      border: "#E4E2F3",
      borderControl: "#8C8C9B",
      success: "#1C803F",
      warning: "#7A6A00",
      error: "#D62828",
    },
    dark: {
      background: "#21222C",
      surface: "#282A36",
      text: "#F8F8F2",
      textMuted: "#9AA8D6",
      accent: "#BD93F9",
      accentText: "#1B1B24",
      accentSecondary: "#FF79C6",
      border: "#44475A",
      borderControl: "#717480",
      success: "#50FA7B",
      warning: "#F1FA8C",
      error: "#FF5555",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    light: {
      background: "#F7F7FA",
      surface: "#FFFFFF",
      text: "#1C1C1E",
      textMuted: "#5E5E66",
      accent: "#1E4FB8",
      accentText: "#FFFFFF",
      accentSecondary: "#551EB8",
      border: "#D1D1D6",
      borderControl: "#8E8E92",
      success: "#1F7A36",
      warning: "#8A6D00",
      error: "#D62828",
    },
    dark: {
      background: "#24283B",
      surface: "#292E42",
      text: "#C0CAF5",
      textMuted: "#8F9BC8",
      accent: "#7AA2F7",
      accentText: "#1B1B24",
      accentSecondary: "#BB9AF7",
      border: "#3B4261",
      borderControl: "#6F779A",
      success: "#9ECE6A",
      warning: "#E0AF68",
      error: "#F7768E",
    },
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    light: {
      background: "#EFF1F5",
      surface: "#FFFFFF",
      text: "#4C4F69",
      textMuted: "#5C5F77",
      accent: "#2A7B22",
      accentText: "#FFFFFF",
      accentSecondary: "#A1488C",
      border: "#DCE0E8",
      borderControl: "#86899C",
      success: "#2E7D22",
      warning: "#92600F",
      error: "#C80E36",
    },
    dark: {
      background: "#1E1E2E",
      surface: "#313244",
      text: "#CDD6F4",
      textMuted: "#A6ADC8",
      accent: "#A6E3A1",
      accentText: "#1B1B24",
      accentSecondary: "#F5C2E7",
      border: "#585B70",
      borderControl: "#777C94",
      success: "#A6E3A1",
      warning: "#F9E2AF",
      error: "#F38BA8",
    },
  },
  {
    id: "nord",
    name: "Nord",
    light: {
      background: "#ECEFF4",
      surface: "#FFFFFF",
      text: "#2E3440",
      textMuted: "#4C566A",
      accent: "#3B5F8A",
      accentText: "#FFFFFF",
      accentSecondary: "#7D6578",
      border: "#D8DEE9",
      borderControl: "#838994",
      success: "#5E7050",
      warning: "#7A6A46",
      error: "#A63A46",
    },
    dark: {
      background: "#2E3440",
      surface: "#3B4252",
      text: "#ECEFF4",
      textMuted: "#D8DEE9",
      accent: "#88C0D0",
      accentText: "#1B1B24",
      accentSecondary: "#C5A8BF",
      border: "#4C566A",
      borderControl: "#878E9C",
      success: "#A3BE8C",
      warning: "#EBCB8B",
      error: "#F29AA3",
    },
  },
  {
    id: "gruvbox",
    name: "Gruvbox",
    light: {
      background: "#F5ECD7",
      surface: "#FFFDF7",
      text: "#3C3836",
      textMuted: "#665C54",
      accent: "#9D3203",
      accentText: "#FFFFFF",
      accentSecondary: "#8F3F71",
      border: "#E0D3B8",
      borderControl: "#8F8678",
      success: "#6E6A0C",
      warning: "#93600F",
      error: "#9D0006",
    },
    dark: {
      background: "#282828",
      surface: "#3C3836",
      text: "#EBDBB2",
      textMuted: "#B5A690",
      accent: "#FE8019",
      accentText: "#1B1B24",
      accentSecondary: "#D58EA3",
      border: "#665C54",
      borderControl: "#8D8270",
      success: "#B8BB26",
      warning: "#FABD2F",
      error: "#FF7B6B",
    },
  },
] as const satisfies readonly ThemePreset[];

export const defaultPreset: ThemePreset = themePresets[0];

export const DEFAULT_PRESET_ID = defaultPreset.id;

export const CUSTOM_PALETTE_PREFIX = "custom:";

export const findThemePreset = (
  presetId: string,
): ThemePreset | undefined =>
  themePresets.find((preset) => preset.id === presetId);

export const findCustomPalette = (
  presetId: string,
  customPalettes: readonly CustomPalette[],
): CustomPalette | undefined => {
  if (!presetId.startsWith(CUSTOM_PALETTE_PREFIX)) {
    return undefined;
  }
  const paletteId = presetId.slice(CUSTOM_PALETTE_PREFIX.length);
  return customPalettes.find((palette) => palette.id === paletteId);
};
