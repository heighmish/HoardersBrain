import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import NumericInput from "@/components/Basic/NumericInput";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { updateCharacterSettings } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { returnToInventory } from "@/utils/navigation";
import { parsePositiveInt, stepIntText } from "@/utils/numbers";
import { router } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

const CharacterSettings = () => {
  const theme = useTheme();
  const character = useSelectedCharacter();

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <AppHeader title="Encumbrance & Weight" />
      <CharacterSettingsBody characterId={character.id} />
    </View>
  );
};

const CharacterSettingsBody = ({ characterId }: { characterId: number }) => {
  const characterQuery = useCharacter(characterId);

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

  return (
    <CharacterSettingsForm
      initial={characterQuery.data}
      characterId={characterId}
    />
  );
};

interface CharacterSettingsFormProps {
  initial: { max_encumbrance: number; weight_tracking: boolean };
  characterId: number;
}

const CharacterSettingsForm: React.FC<CharacterSettingsFormProps> = ({
  initial,
  characterId,
}) => {
  const db = useDatabase();
  const [maxEncumbranceInput, setMaxEncumbranceInput] = useState(
    initial.max_encumbrance.toFixed(0),
  );
  const [weightTracking, setWeightTracking] = useState(initial.weight_tracking);
  const { submitting, error, run } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const parsedMaxEncumbrance = parsePositiveInt(maxEncumbranceInput);

  const stepMaxEncumbrance = (delta: number) => {
    setMaxEncumbranceInput((current) =>
      parsePositiveInt(current) === null
        ? current
        : stepIntText(current, delta, { min: 1 }),
    );
  };

  const saveSettings = () => {
    if (parsedMaxEncumbrance === null) {
      return;
    }

    run(async () => {
      await updateCharacterSettings(db, characterId, {
        max_encumbrance: parsedMaxEncumbrance,
        weight_tracking: weightTracking,
      });
      router.back();
    }, "Failed to save settings.");
  };

  return (
    <KeyboardAwareScrollView
      style={styles.flex}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <View style={styles.section}>
        <ThemedText variant="headline" accessibilityRole="header">
          Max Encumbrance
        </ThemedText>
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
            parsedMaxEncumbrance === null
              ? "Enter a whole number greater than 0"
              : null
          }
          testID="character-max-encumbrance-error"
        />
      </View>

      <DisclosureCard>
        <SwitchRow
          label="Weight Tracking"
          value={weightTracking}
          onValueChange={setWeightTracking}
          testID="character-weight-tracking-toggle"
          switchTestID="character-weight-tracking-switch"
        />
      </DisclosureCard>

      <InlineError message={error} />

      <Button
        title="Save"
        onPress={saveSettings}
        testID="character-settings-save"
        loading={submitting}
        disabled={submitting || parsedMaxEncumbrance === null}
        fullWidth
      />
    </KeyboardAwareScrollView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
});

export default CharacterSettings;
