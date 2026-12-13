import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import { Page, PageScroll } from "@/components/Basic/Page";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import {
  EncumbranceBandsEditor,
  useEncumbranceBandsDraft,
} from "@/components/settings/EncumbranceBandsEditor";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { updateCharacterSettings } from "@/db/repositories";
import type { Character, EncumbranceBand } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterEncumbranceBands } from "@/hooks/useCharacterEncumbranceBands";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { deriveMaxEncumbranceFromStat } from "@/utils/encumbrance";
import { returnToInventory } from "@/utils/navigation";
import {
  formatDecimal,
  parsePositiveInt,
  parsePositiveNumber,
  stepDecimalText,
  stepIntText,
} from "@/utils/numbers";
import { trimmedOrNull } from "@/utils/text";
import { router } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const DEFAULT_STAT_VALUE = "10";
const DEFAULT_STAT_MULTIPLIER = "15";

const stepPositiveInt = (current: string, delta: number): string =>
  parsePositiveInt(current) === null
    ? current
    : stepIntText(current, delta, { min: 1 });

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

  if (
    characterQuery.status !== "ready" ||
    bandsQuery.error !== undefined ||
    !bandsQuery.isReady
  ) {
    return (
      <QueryScreenState
        status={
          characterQuery.status !== "ready"
            ? characterQuery.status
            : bandsQuery.error !== undefined
              ? "error"
              : "loading"
        }
        errorMessage="Failed to load character settings"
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
  const bandsDraft = useEncumbranceBandsDraft(initialBands);
  const bandsValidation = bandsDraft.validation;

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

  const stepMaxEncumbrance = (delta: number) => {
    setMaxEncumbranceInput((current) => stepPositiveInt(current, delta));
  };

  const stepStatValue = (delta: number) => {
    setStatValueInput((current) => stepPositiveInt(current, delta));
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

  const canSave = !submitting && effectiveMax !== null && bandsValidation.ok;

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
              {derivedMax !== null &&
              parsedStatValue !== null &&
              parsedMultiplier !== null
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

      <EncumbranceBandsEditor draft={bandsDraft} effectiveMax={effectiveMax} />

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
});

export default CharacterSettings;
