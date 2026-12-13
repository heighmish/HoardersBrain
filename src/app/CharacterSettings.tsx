import { ChipRadioGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import IconButton from "@/components/Basic/IconButton";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import { Page, PageScroll } from "@/components/Basic/Page";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { updateCharacterSettings } from "@/db/repositories";
import type { Character, EncumbranceBand, EncumbranceTone } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterEncumbranceBands } from "@/hooks/useCharacterEncumbranceBands";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  DEFAULT_ENCUMBRANCE_BANDS,
  deriveMaxEncumbranceFromStat,
  ENCUMBRANCE_TONE_OPTIONS,
  type EncumbranceBandLike,
  formatWeight,
  MAX_ENCUMBRANCE_BANDS,
  validateEncumbranceBands,
} from "@/utils/encumbrance";
import { returnToInventory } from "@/utils/navigation";
import {
  formatDecimal,
  parsePositiveInt,
  parsePositiveNumber,
  stepDecimalText,
  stepIntText,
} from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useReducer, useState } from "react";
import { StyleSheet, View } from "react-native";

const PERCENT_INPUT_WIDTH = 92;
const DEFAULT_STAT_VALUE = "10";
const DEFAULT_STAT_MULTIPLIER = "15";

interface BandDraft {
  id: number;
  label: string;
  percentText: string;
  tone: EncumbranceTone;
  isBase: boolean;
}

interface BandsState {
  items: BandDraft[];
  nextId: number;
}

type BandsAction =
  | { type: "UPDATE_LABEL"; id: number; label: string }
  | { type: "UPDATE_PERCENT"; id: number; percentText: string }
  | { type: "UPDATE_TONE"; id: number; tone: EncumbranceTone }
  | { type: "REMOVE"; id: number }
  | { type: "ADD" }
  | { type: "RESET_DEFAULTS" };

const parsePercentInput = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

const formatExactPercent = (ratio: number): string =>
  String(Number((ratio * 100).toPrecision(12)));

const toBandDrafts = (source: readonly EncumbranceBandLike[]): BandsState => {
  const ordered = [...source].sort(
    (a, b) => a.threshold_ratio - b.threshold_ratio,
  );
  const items = ordered.map((band, index) => ({
    id: index + 1,
    label: band.label,
    percentText: formatExactPercent(band.threshold_ratio),
    tone: band.tone,
    isBase: index === 0,
  }));
  return { items, nextId: items.length + 1 };
};

const nextThresholdPercent = (items: readonly BandDraft[]): string => {
  let highest = 0;
  for (const item of items) {
    const parsed = parsePercentInput(item.percentText);
    if (parsed !== null && parsed > highest) {
      highest = parsed;
    }
  }
  return String(highest === 0 ? 100 : Math.round(highest + 50));
};

const bandsReducer = (state: BandsState, action: BandsAction): BandsState => {
  switch (action.type) {
    case "UPDATE_LABEL": {
      const target = state.items.find((item) => item.id === action.id);
      if (target === undefined || target.label === action.label) {
        return state;
      }
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.id ? { ...item, label: action.label } : item,
        ),
      };
    }
    case "UPDATE_PERCENT": {
      const target = state.items.find((item) => item.id === action.id);
      if (
        target === undefined ||
        target.isBase ||
        target.percentText === action.percentText
      ) {
        return state;
      }
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.id
            ? { ...item, percentText: action.percentText }
            : item,
        ),
      };
    }
    case "UPDATE_TONE": {
      const target = state.items.find((item) => item.id === action.id);
      if (target === undefined || target.tone === action.tone) {
        return state;
      }
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.id ? { ...item, tone: action.tone } : item,
        ),
      };
    }
    case "REMOVE": {
      const target = state.items.find((item) => item.id === action.id);
      if (target === undefined || target.isBase) {
        return state;
      }
      return {
        ...state,
        items: state.items.filter((item) => item.id !== action.id),
      };
    }
    case "ADD": {
      if (state.items.length >= MAX_ENCUMBRANCE_BANDS) {
        return state;
      }
      const nextBand: BandDraft = {
        id: state.nextId,
        label: `Band ${state.items.length + 1}`,
        percentText: nextThresholdPercent(state.items),
        tone: "warning",
        isBase: false,
      };
      return {
        items: [...state.items, nextBand],
        nextId: state.nextId + 1,
      };
    }
    case "RESET_DEFAULTS":
      return toBandDrafts(DEFAULT_ENCUMBRANCE_BANDS);
  }
};

const validateDraftBands = (drafts: readonly BandDraft[]) => {
  const parsed: EncumbranceBandLike[] = [];
  for (const draft of drafts) {
    const percent = draft.isBase ? 0 : parsePercentInput(draft.percentText);
    if (percent === null) {
      return {
        ok: false as const,
        error: "Enter a threshold percentage of 0 or greater.",
      };
    }
    parsed.push({
      label: draft.label,
      threshold_ratio: percent / 100,
      tone: draft.tone,
    });
  }
  return validateEncumbranceBands(parsed);
};

const CharacterSettings = () => {
  const character = useSelectedCharacter();

  return (
    <Page title="Encumbrance & Weight">
      <CharacterSettingsBody characterId={character.id} />
    </Page>
  );
};

const CharacterSettingsBody = ({ characterId }: { characterId: number }) => {
  const characterQuery = useCharacter(characterId);
  const bandsQuery = useCharacterEncumbranceBands(characterId);

  if (characterQuery.status !== "ready") {
    return (
      <QueryScreenState
        status={characterQuery.status}
        errorMessage="Failed to load character settings"
        missingMessage="Character not found."
        onBack={returnToInventory}
      />
    );
  }

  if (bandsQuery.error !== undefined) {
    return (
      <QueryScreenState
        status="error"
        errorMessage="Failed to load encumbrance bands"
        missingMessage="Character not found."
        onBack={returnToInventory}
      />
    );
  }

  if (!bandsQuery.isReady) {
    return (
      <QueryScreenState
        status="loading"
        errorMessage="Failed to load encumbrance bands"
        missingMessage="Character not found."
        onBack={returnToInventory}
      />
    );
  }

  return (
    <CharacterSettingsForm
      key={characterId}
      initial={characterQuery.data}
      initialBands={bandsQuery.data}
      characterId={characterId}
    />
  );
};

interface CharacterSettingsFormProps {
  initial: Character;
  initialBands: readonly EncumbranceBand[];
  characterId: number;
}

const CharacterSettingsForm: React.FC<CharacterSettingsFormProps> = ({
  initial,
  initialBands,
  characterId,
}) => {
  const db = useDatabase();
  const theme = useTheme();
  const initialDerive =
    initial.encumbrance_stat_value !== null &&
    initial.encumbrance_stat_multiplier !== null;

  const [maxEncumbranceInput, setMaxEncumbranceInput] = useState(
    initial.max_encumbrance.toFixed(0),
  );
  const [weightTracking, setWeightTracking] = useState(initial.weight_tracking);
  const [deriveFromStat, setDeriveFromStat] = useState(initialDerive);
  const [statNameInput, setStatNameInput] = useState(
    initial.encumbrance_stat_name ?? "",
  );
  const [statValueInput, setStatValueInput] = useState(
    initial.encumbrance_stat_value !== null
      ? String(initial.encumbrance_stat_value)
      : DEFAULT_STAT_VALUE,
  );
  const [statMultiplierInput, setStatMultiplierInput] = useState(
    initial.encumbrance_stat_multiplier !== null
      ? String(initial.encumbrance_stat_multiplier)
      : DEFAULT_STAT_MULTIPLIER,
  );
  const [bandsState, dispatchBands] = useReducer(
    bandsReducer,
    initialBands,
    (rows) =>
      toBandDrafts(rows.length > 0 ? rows : DEFAULT_ENCUMBRANCE_BANDS),
  );

  const { submitting, error, run } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const parsedManualMax = parsePositiveInt(maxEncumbranceInput);
  const parsedStatValue = parsePositiveInt(statValueInput);
  const parsedMultiplier = parsePositiveNumber(statMultiplierInput);
  const derivedMax =
    parsedStatValue !== null && parsedMultiplier !== null
      ? deriveMaxEncumbranceFromStat(parsedStatValue, parsedMultiplier)
      : null;

  const effectiveMax = deriveFromStat ? derivedMax : parsedManualMax;
  const bandsValidation = validateDraftBands(bandsState.items);

  const toneOptions = ENCUMBRANCE_TONE_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
    color: theme.colors[option.value],
    textColor: theme.colors.accentText,
  }));

  const stepMaxEncumbrance = (delta: number) => {
    setMaxEncumbranceInput((current) =>
      parsePositiveInt(current) === null
        ? current
        : stepIntText(current, delta, { min: 1 }),
    );
  };

  const stepStatValue = (delta: number) => {
    setStatValueInput((current) =>
      parsePositiveInt(current) === null
        ? current
        : stepIntText(current, delta, { min: 1 }),
    );
  };

  const stepMultiplier = (delta: number) => {
    setStatMultiplierInput((current) =>
      parsePositiveNumber(current) === null
        ? current
        : stepDecimalText(current, delta, 0.5),
    );
  };

  const toggleDeriveFromStat = (nextValue: boolean) => {
    if (!nextValue && derivedMax !== null) {
      setMaxEncumbranceInput(String(derivedMax));
    }
    setDeriveFromStat(nextValue);
  };

  const statError = (() => {
    if (!deriveFromStat) {
      return null;
    }
    if (parsedStatValue === null) {
      return "Enter a stat value greater than 0";
    }
    if (parsedMultiplier === null) {
      return "Enter a multiplier greater than 0";
    }
    if (derivedMax === null) {
      return "Derived limit must be at least 1";
    }
    return null;
  })();

  const canSave =
    !submitting && effectiveMax !== null && bandsValidation.ok;

  const saveSettings = () => {
    if (effectiveMax === null || !bandsValidation.ok) {
      return;
    }

    run(async () => {
      await updateCharacterSettings(db, characterId, {
        max_encumbrance: effectiveMax,
        weight_tracking: weightTracking,
        encumbrance_stat_name: deriveFromStat
          ? trimmedOrNull(statNameInput)
          : null,
        encumbrance_stat_value: deriveFromStat ? parsedStatValue : null,
        encumbrance_stat_multiplier: deriveFromStat ? parsedMultiplier : null,
        bands: bandsValidation.bands,
      });
      router.back();
    }, "Failed to save settings.");
  };

  const statDisplayLabel = statNameInput.trim() || "Stat";

  return (
    <PageScroll
      gap="lg"
      footer={
        <Button
          title="Save"
          onPress={saveSettings}
          testID="character-settings-save"
          loading={submitting}
          disabled={!canSave}
          fullWidth
        />
      }
    >
      <View style={styles.maxEncumbrance}>
        <ThemedText variant="headline" accessibilityRole="header">
          Max Encumbrance
        </ThemedText>
        {deriveFromStat ? (
          <View
            style={[
              styles.derivedSummary,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            testID="character-derived-encumbrance-summary"
          >
            <ThemedText variant="title" tabularNums>
              {derivedMax !== null ? String(derivedMax) : "—"}
            </ThemedText>
            <ThemedText variant="caption" tabularNums>
              {derivedMax !== null && parsedStatValue !== null && parsedMultiplier !== null
                ? `${statDisplayLabel} (${parsedStatValue}) × ${formatDecimal(parsedMultiplier)}`
                : "Derived from stat"}
            </ThemedText>
          </View>
        ) : (
          <>
            <NumericInput
              label="Max encumbrance"
              value={maxEncumbranceInput}
              onChangeText={setMaxEncumbranceInput}
              buttonIncrement={() => stepMaxEncumbrance(1)}
              buttonDecrement={() => stepMaxEncumbrance(-1)}
              placeholder="100"
              testID="character-max-encumbrance-input"
            />
            <InlineError
              message={
                parsedManualMax === null
                  ? "Enter a whole number greater than 0"
                  : null
              }
              testID="character-max-encumbrance-error"
            />
          </>
        )}
      </View>

      <DisclosureCard>
        <SwitchRow
          label="Weight Tracking"
          value={weightTracking}
          onValueChange={setWeightTracking}
          testID="character-weight-tracking-toggle"
        />
      </DisclosureCard>

      <Section label="Stat-derived limit">
        <DisclosureCard divided>
          <SwitchRow
            label="Derive from stat"
            value={deriveFromStat}
            onValueChange={toggleDeriveFromStat}
            testID="character-derive-encumbrance-toggle"
          />
          {deriveFromStat ? (
            <View style={styles.cardBody}>
              <View style={styles.fieldGroup}>
                <ThemedText variant="subhead">Stat name</ThemedText>
                <Input
                  variant="inset"
                  value={statNameInput}
                  onChangeText={setStatNameInput}
                  placeholder="Strength"
                  testID="character-stat-name-input"
                />
              </View>
              <View style={styles.fieldGroup}>
                <ThemedText variant="subhead">Stat value</ThemedText>
                <NumericInput
                  label="Stat value"
                  keyboardType="number-pad"
                  value={statValueInput}
                  onChangeText={setStatValueInput}
                  decrementDisabled={
                    parsedStatValue !== null && parsedStatValue <= 1
                  }
                  decrementTestID="character-stat-value-decrement"
                  incrementTestID="character-stat-value-increment"
                  buttonDecrement={() => stepStatValue(-1)}
                  buttonIncrement={() => stepStatValue(1)}
                  placeholder={DEFAULT_STAT_VALUE}
                  testID="character-stat-value-input"
                />
              </View>
              <View style={styles.fieldGroup}>
                <ThemedText variant="subhead">Multiplier</ThemedText>
                <NumericInput
                  label="Multiplier"
                  keyboardType="decimal-pad"
                  value={statMultiplierInput}
                  onChangeText={setStatMultiplierInput}
                  decrementDisabled={
                    parsedMultiplier !== null && parsedMultiplier <= 0.5
                  }
                  decrementTestID="character-stat-multiplier-decrement"
                  incrementTestID="character-stat-multiplier-increment"
                  buttonDecrement={() => stepMultiplier(-1)}
                  buttonIncrement={() => stepMultiplier(1)}
                  placeholder={DEFAULT_STAT_MULTIPLIER}
                  testID="character-stat-multiplier-input"
                />
              </View>
              <InlineError
                message={statError}
                testID="character-stat-derived-error"
              />
            </View>
          ) : null}
        </DisclosureCard>
      </Section>

      <Section label="Encumbrance bands" gap="sm">
        <DisclosureCard divided>
          {bandsState.items.map((band, index) => {
            const parsedPercent = band.isBase
              ? 0
              : parsePercentInput(band.percentText);
            const previewWeight =
              effectiveMax !== null && parsedPercent !== null
                ? formatWeight((parsedPercent / 100) * effectiveMax)
                : null;

            return (
              <View
                key={band.id}
                style={styles.bandRow}
                testID={`encumbrance-band-row-${index}`}
              >
                <View style={styles.bandHeader}>
                  <Input
                    variant="inset"
                    value={band.label}
                    onChangeText={(label) =>
                      dispatchBands({ type: "UPDATE_LABEL", id: band.id, label })
                    }
                    placeholder="Band label"
                    accessibilityLabel={`Band ${index + 1} label`}
                    testID={`encumbrance-band-label-${index}`}
                    style={styles.bandLabelInput}
                  />
                  {!band.isBase ? (
                    <IconButton
                      accessibilityLabel={`Remove ${band.label.trim() || `band ${index + 1}`}`}
                      onPress={() =>
                        dispatchBands({ type: "REMOVE", id: band.id })
                      }
                      testID={`encumbrance-band-remove-${index}`}
                    >
                      <AntDesign
                        name="close"
                        size={layout.icon.md}
                        color={theme.colors.textMuted}
                      />
                    </IconButton>
                  ) : null}
                </View>

                <View style={styles.thresholdRow}>
                  <ThemedText variant="subhead">Starts at</ThemedText>
                  {band.isBase ? (
                    <ThemedText variant="body" tabularNums>
                      0%
                    </ThemedText>
                  ) : (
                    <View style={styles.percentField}>
                      <Input
                        variant="inset"
                        keyboardType="decimal-pad"
                        value={band.percentText}
                        onChangeText={(percentText) =>
                          dispatchBands({
                            type: "UPDATE_PERCENT",
                            id: band.id,
                            percentText,
                          })
                        }
                        placeholder="100"
                        accessibilityLabel={`Band ${index + 1} threshold percent`}
                        testID={`encumbrance-band-threshold-${index}`}
                        style={styles.percentInput}
                      />
                      <ThemedText variant="body">%</ThemedText>
                    </View>
                  )}
                  {previewWeight !== null ? (
                    <ThemedText variant="caption" tabularNums>
                      ≥ {previewWeight}
                    </ThemedText>
                  ) : null}
                </View>

                <ChipRadioGroup
                  options={toneOptions}
                  value={band.tone}
                  onChange={(tone) =>
                    dispatchBands({ type: "UPDATE_TONE", id: band.id, tone })
                  }
                  accessibilityLabel={`${band.label.trim() || `Band ${index + 1}`} tone`}
                  testIdPrefix={`encumbrance-band-tone-${index}`}
                />
              </View>
            );
          })}
        </DisclosureCard>

        <InlineError
          message={bandsValidation.ok ? null : bandsValidation.error}
          testID="encumbrance-bands-error"
        />

        <View style={styles.bandActions}>
          <Button
            title="Add band"
            variant="secondary"
            size="sm"
            onPress={() => dispatchBands({ type: "ADD" })}
            disabled={bandsState.items.length >= MAX_ENCUMBRANCE_BANDS}
            testID="encumbrance-band-add"
          />
          <Button
            title="Reset defaults"
            variant="secondary"
            size="sm"
            onPress={() => dispatchBands({ type: "RESET_DEFAULTS" })}
            testID="encumbrance-bands-reset"
          />
        </View>
      </Section>

      <InlineError message={error} />
    </PageScroll>
  );
};

const styles = StyleSheet.create({
  maxEncumbrance: {
    gap: spacing.sm,
  },
  derivedSummary: {
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardBody: {
    padding: spacing.md,
    gap: spacing.md,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  bandRow: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  bandHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  bandLabelInput: {
    flex: 1,
  },
  thresholdRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  percentField: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  percentInput: {
    width: PERCENT_INPUT_WIDTH,
  },
  bandActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
});

export default CharacterSettings;
