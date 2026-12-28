import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import { Page, PageScroll } from "@/components/Basic/Page";
import SegmentedControl from "@/components/Basic/SegmentedControl";
import ThemedText from "@/components/Basic/ThemedText";
import {
  PaletteSemantics,
  ThemeMode,
  radius,
  spacing,
} from "@/constants/theme";
import { themePresets } from "@/constants/themePresets";
import { useTheme } from "@/stores/ThemeContext";
import { StyleSheet, View } from "react-native";

const SWATCH_SIZE = 14; // Compact circular palette swatch dot

const THEME_MODE_OPTIONS: readonly { value: ThemeMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const SWATCH_KEYS: readonly (keyof PaletteSemantics)[] = [
  "accent",
  "accentSecondary",
  "success",
  "warning",
  "error",
];

const modeLabel = (mode: ThemeMode): string =>
  THEME_MODE_OPTIONS.find((option) => option.value === mode)?.label ?? mode;

const SwatchStrip = ({ palette }: { palette: PaletteSemantics }) => (
  <View
    style={styles.swatchRow}
    importantForAccessibility="no-hide-descendants"
    accessibilityElementsHidden
  >
    {SWATCH_KEYS.map((key) => (
      <View
        key={key}
        style={[styles.swatch, { backgroundColor: palette[key] }]}
      />
    ))}
  </View>
);

const ThemeSettings = () => {
  const theme = useTheme();
  const { presetId, presetName, mode, selectPreset, setMode } = theme;

  return (
    <Page title="Theme">
      <PageScroll>
        <ThemedText variant="subhead" testID="theme-state-line">
          {presetName} · {modeLabel(mode)}
        </ThemedText>

        <Section label="Mode">
          <SegmentedControl
            options={THEME_MODE_OPTIONS}
            value={mode}
            onChange={setMode}
            accessibilityLabel="Theme mode"
            testIdPrefix="theme-mode"
          />
        </Section>

        <Section label="Presets">
          <DisclosureCard divided>
            {themePresets.map((preset) => (
              <ListRow
                key={preset.id}
                title={preset.name}
                selected={presetId === preset.id}
                onPress={() => selectPreset(preset.id)}
                testID={`theme-preset-${preset.id}`}
                trailing={<SwatchStrip palette={preset[theme.resolvedMode]} />}
              />
            ))}
          </DisclosureCard>
        </Section>
      </PageScroll>
    </Page>
  );
};

const styles = StyleSheet.create({
  swatchRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: radius.full,
  },
});

export default ThemeSettings;
