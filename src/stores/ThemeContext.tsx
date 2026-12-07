import { THEME_SETTINGS } from "@/constants/CacheKeys";
import {
  PALETTE_SEMANTIC_KEYS,
  PaletteSemantics,
  ResolvedThemeMode,
  ThemeColors,
  ThemeMode,
  ThemeTypography,
  buildThemeColors,
  buildTypography,
  isHexColor,
  layout,
  motion,
  opacity,
  radius,
  shadows,
  spacing,
} from "@/constants/theme";
import {
  CUSTOM_PALETTE_PREFIX,
  CustomPalette,
  DEFAULT_PRESET_ID,
  defaultPreset,
  findCustomPalette,
  findThemePreset,
} from "@/constants/themePresets";
import { usePersistedState } from "@/stores/usePersistedState";
import { useIsFocused } from "expo-router";
import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
} from "react";
import { Appearance, useColorScheme } from "react-native";

type PersistedThemeSettings = {
  presetId: string;
  mode: ThemeMode;
  customPalettes: CustomPalette[];
};

const DEFAULT_THEME_SETTINGS: PersistedThemeSettings = {
  presetId: DEFAULT_PRESET_ID,
  mode: "system",
  customPalettes: [],
};

type ThemeContextType = {
  presetId: string;
  presetName: string;
  mode: ThemeMode;
  resolvedMode: ResolvedThemeMode;
  colors: ThemeColors;
  type: ThemeTypography;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: typeof shadows;
  motion: typeof motion;
  layout: typeof layout;
  opacity: typeof opacity;
  customPalettes: CustomPalette[];
  selectPreset: (presetId: string) => void;
  setMode: (mode: ThemeMode) => void;
  upsertCustomPalette: (palette: CustomPalette) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_MODES: readonly ThemeMode[] = ["system", "light", "dark"];

const isThemeMode = (value: unknown): value is ThemeMode =>
  typeof value === "string" && THEME_MODES.includes(value as ThemeMode);

const isPaletteSemantics = (value: unknown): value is PaletteSemantics => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return PALETTE_SEMANTIC_KEYS.every(
    (key) =>
      typeof candidate[key] === "string" &&
      isHexColor(candidate[key] as string),
  );
};

const parseStoredSettings = (raw: unknown): PersistedThemeSettings => {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Stored theme settings are not an object");
  }
  const candidate = raw as Record<string, unknown>;
  const customPalettes = Array.isArray(candidate.customPalettes)
    ? candidate.customPalettes.filter(
        (palette): palette is CustomPalette =>
          typeof palette === "object" &&
          palette !== null &&
          typeof (palette as Record<string, unknown>).id === "string" &&
          typeof (palette as Record<string, unknown>).name === "string" &&
          isPaletteSemantics(palette),
      )
    : [];
  const rawPresetId =
    typeof candidate.presetId === "string"
      ? candidate.presetId
      : DEFAULT_PRESET_ID;
  const presetExists =
    findThemePreset(rawPresetId) !== undefined ||
    findCustomPalette(rawPresetId, customPalettes) !== undefined;
  return {
    presetId: presetExists ? rawPresetId : DEFAULT_PRESET_ID,
    mode: isThemeMode(candidate.mode) ? candidate.mode : "system",
    customPalettes,
  };
};

const resolvePalette = (
  presetId: string,
  resolvedMode: ResolvedThemeMode,
  customPalettes: readonly CustomPalette[],
): { name: string; colors: ThemeColors } => {
  const custom = findCustomPalette(presetId, customPalettes);
  if (custom !== undefined) {
    const { id: _id, name, ...semantics } = custom;
    return { name, colors: buildThemeColors(semantics) };
  }
  const preset =
    presetId.startsWith(CUSTOM_PALETTE_PREFIX)
      ? defaultPreset
      : (findThemePreset(presetId) ?? defaultPreset);
  return { name: preset.name, colors: preset[resolvedMode] };
};

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const [settings, setSettings] = usePersistedState<PersistedThemeSettings>(
    THEME_SETTINGS,
    parseStoredSettings,
    DEFAULT_THEME_SETTINGS,
    {
      loadErrorMessage: "[ThemeContext]: Error loading theme settings",
      persistErrorMessage: "[ThemeContext]: Error persisting theme settings",
    },
  );
  const systemColorScheme = useColorScheme();

  useEffect(() => {
    Appearance.setColorScheme(
      settings.mode === "system" ? "auto" : settings.mode,
    );
  }, [settings.mode]);

  const resolvedMode: ResolvedThemeMode =
    settings.mode === "system"
      ? systemColorScheme === "dark"
        ? "dark"
        : "light"
      : settings.mode;

  const selectPreset = useCallback(
    (presetId: string) => {
      setSettings((previous) =>
        previous.presetId === presetId ? previous : { ...previous, presetId },
      );
    },
    [setSettings],
  );

  const setMode = useCallback(
    (mode: ThemeMode) => {
      setSettings((previous) =>
        previous.mode === mode ? previous : { ...previous, mode },
      );
    },
    [setSettings],
  );

  const upsertCustomPalette = useCallback(
    (nextPalette: CustomPalette) => {
      setSettings((previous) => {
        const exists = previous.customPalettes.some(
          (existing) => existing.id === nextPalette.id,
        );
        return {
          ...previous,
          customPalettes: exists
            ? previous.customPalettes.map((existing) =>
                existing.id === nextPalette.id ? nextPalette : existing,
              )
            : [...previous.customPalettes, nextPalette],
        };
      });
    },
    [setSettings],
  );

  const value = useMemo<ThemeContextType>(() => {
    const { name, colors } = resolvePalette(
      settings.presetId,
      resolvedMode,
      settings.customPalettes,
    );
    return {
      presetId: settings.presetId,
      presetName: name,
      mode: settings.mode,
      resolvedMode,
      colors,
      type: buildTypography(colors),
      spacing,
      radius,
      shadows,
      motion,
      layout,
      opacity,
      customPalettes: settings.customPalettes,
      selectPreset,
      setMode,
      upsertCustomPalette,
    };
  }, [
    settings.presetId,
    settings.mode,
    settings.customPalettes,
    resolvedMode,
    selectPreset,
    setMode,
    upsertCustomPalette,
  ]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

/**
 * Defers theme context updates to a React transition while a screen is not
 * focused so heavy background tabs never block urgent theme paints on the
 * active screen, while still syncing in the background before swipe-back.
 */
export const DeferredThemeScope = ({ children }: { children: ReactNode }) => {
  const isFocused = useIsFocused();
  const live = useTheme();
  const deferred = useDeferredValue(live);

  return (
    <ThemeContext.Provider value={isFocused ? live : deferred}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);

  if (context === undefined) {
    throw new Error("Hook must be used within a theme provider");
  }
  return context;
};
