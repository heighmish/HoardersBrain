import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Field from "@/components/Basic/Field";
import NumericInput from "@/components/Basic/NumericInput";
import { Page, PageScroll } from "@/components/Basic/Page";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import { InlineError } from "@/components/Basic/ThemedText";
import { useDatabase } from "@/db/DatabaseProvider";
import { updateCharacterSettings } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { returnToInventory } from "@/utils/navigation";
import { parsePositiveInt, stepIntText } from "@/utils/numbers";
import { router } from "expo-router";
import React, { useState } from "react";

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
  const atMinEncumbrance =
    parsedMaxEncumbrance !== null && parsedMaxEncumbrance <= 1;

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
    <PageScroll
      gap="lg"
      footer={
        <Button
          title="Save"
          onPress={saveSettings}
          testID="character-settings-save"
          loading={submitting}
          disabled={submitting || parsedMaxEncumbrance === null}
          fullWidth
        />
      }
    >
      <Field
        label="Max Encumbrance"
        error={
          parsedMaxEncumbrance === null
            ? "Enter a whole number greater than 0"
            : null
        }
        errorTestID="character-max-encumbrance-error"
      >
        <NumericInput
          label="Max encumbrance"
          value={maxEncumbranceInput}
          onChangeText={setMaxEncumbranceInput}
          decrementDisabled={atMinEncumbrance}
          buttonIncrement={() => stepMaxEncumbrance(1)}
          buttonDecrement={() => stepMaxEncumbrance(-1)}
          placeholder="100"
          testID="character-max-encumbrance-input"
        />
      </Field>

      <DisclosureCard>
        <SwitchRow
          label="Weight Tracking"
          value={weightTracking}
          onValueChange={setWeightTracking}
          testID="character-weight-tracking-toggle"
        />
      </DisclosureCard>

      <InlineError message={error} />
    </PageScroll>
  );
};

export default CharacterSettings;
