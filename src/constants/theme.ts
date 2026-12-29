import type { TextStyle } from "react-native";

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

export const shadows = {
  card: "0 1px 2px rgba(0, 0, 0, 0.05)",
  raised: "0 4px 12px rgba(0, 0, 0, 0.10)",
} as const;

export const motion = {
  fast: 150,
  base: 250,
  slow: 400,
} as const;

export const layout = {
  touchMin: 44,
  rowMin: 48,
  controlSm: 36,
  controlMd: 50,
  hairline: 1,
  rarityBar: 3,
  gutter: {
    tab: spacing.sm,
    page: spacing.md,
  },
  icon: {
    xs: 12,
    md: 20,
    lg: 24,
  },
} as const;

export const opacity = {
  pressed: 0.7,
  disabled: 0.4,
} as const;

export type ThemeMode = "system" | "light" | "dark";

export type ResolvedThemeMode = "light" | "dark";

export const PALETTE_SEMANTIC_KEYS = [
  "background",
  "surface",
  "text",
  "textMuted",
  "accent",
  "accentSecondary",
  "border",
  "success",
  "warning",
  "error",
] as const;

export type PaletteSemantics = {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  accent: string;
  accentSecondary: string;
  border: string;
  success: string;
  warning: string;
  error: string;
};

export type ThemeColors = PaletteSemantics & {
  accentText: string;
  borderControl: string;
};

const DEFAULT_ACCENT_TEXT = "#FFFFFF";

export const buildThemeColors = (palette: PaletteSemantics): ThemeColors => ({
  ...palette,
  accentText: DEFAULT_ACCENT_TEXT,
  borderControl: palette.textMuted,
});

export const buildTypography = (colors: ThemeColors) =>
  ({
    largeTitle: {
      fontSize: 34,
      lineHeight: 41,
      fontWeight: "700",
      color: colors.text,
    },
    title: {
      fontSize: 22,
      lineHeight: 28,
      fontWeight: "600",
      color: colors.text,
    },
    headline: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: "600",
      color: colors.text,
    },
    body: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: "400",
      color: colors.text,
    },
    subhead: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: "400",
      color: colors.textMuted,
    },
    footnote: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "400",
      color: colors.textMuted,
    },
    caption: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "400",
      color: colors.textMuted,
    },
  }) satisfies Record<string, TextStyle>;

export type ThemeTypography = ReturnType<typeof buildTypography>;

const hexPattern = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const isHexColor = (value: string): boolean =>
  hexPattern.test(value.trim());
