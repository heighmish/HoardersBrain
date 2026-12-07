import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import NumericInput from "@/components/Basic/NumericInput";
import { Page, PageScroll } from "@/components/Basic/Page";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { useDatabase } from "@/db/DatabaseProvider";
import { updateCharacterSettings } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { spacing } from "@/constants/theme";
import { returnToInventory } from "@/utils/navigation";
import { parsePositiveInt, stepIntText } from "@/utils/numbers";
import { router } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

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
    <PageScroll gap="lg">
      <View style={styles.maxEncumbrance}>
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
    </PageScroll>
  );
};

const styles = StyleSheet.create({
  maxEncumbrance: {
    gap: spacing.sm,
  },
});

export default CharacterSettings;
