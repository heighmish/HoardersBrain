import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import ThemedText from "@/components/Basic/ThemedText";
import {
  PaletteSemantics,
  ThemeMode,
  radius,
  spacing,
} from "@/constants/theme";
import { themePresets } from "@/constants/themePresets";
import { useTheme } from "@/stores/ThemeContext";
import { ScrollView, StyleSheet, View } from "react-native";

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
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="Theme" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <ThemedText variant="subhead" testID="theme-state-line">
          {presetName} · {modeLabel(mode)}
        </ThemedText>

        <View style={styles.section}>
          <SectionLabel label="Mode" />
          <ChipGroup
            accessibilityRole="radiogroup"
            accessibilityLabel="Theme mode"
          >
            {THEME_MODE_OPTIONS.map(({ value, label }) => (
              <BadgeChip
                key={value}
                label={label}
                accessibilityRole="radio"
                onPress={() => setMode(value)}
                selected={mode === value}
                testID={`theme-mode-${value}`}
              />
            ))}
          </ChipGroup>
        </View>

        <View style={styles.section}>
          <SectionLabel label="Presets" />
          <DisclosureCard>
            {themePresets.map((preset, index) => (
              <View key={preset.id}>
                {index > 0 ? <CardDivider /> : null}
                <ListRow
                  title={preset.name}
                  selected={presetId === preset.id}
                  onPress={() => selectPreset(preset.id)}
                  testID={`theme-preset-${preset.id}`}
                  trailing={
                    <SwatchStrip palette={preset[theme.resolvedMode]} />
                  }
                />
              </View>
            ))}
          </DisclosureCard>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: spacing.md,
    gap: spacing.md,
  },
  section: {
    gap: spacing.sm,
  },
  swatchRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: radius.full,
  },
});

export default ThemeSettings;
