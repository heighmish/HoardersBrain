import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import NumericInput from "@/components/Basic/NumericInput";
import { Page, PageScroll } from "@/components/Basic/Page";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import { InlineError } from "@/components/Basic/ThemedText";
import { NameDescriptionFields } from "@/components/NameDescriptionFields";
import { RarityDisclosure } from "@/components/RarityPicker";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  createStorageContainer,
  StorageInput,
  updateStorageContainer,
} from "@/db/repositories";
import type { Storage } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import { useContainer } from "@/hooks/useContainer";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { returnToInventory } from "@/utils/navigation";
import {
  parseNonNegative,
  stepDecimalText,
  type NonNegativeNumber,
} from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { trimmedOrNull } from "@/utils/text";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";

interface StorageDraft {
  name: string;
  description: string;
  carrying: boolean;
  is_fixed_weight: boolean;
  rarity_id: number | null;
}

const createInitialDraft = (storage: Storage | null): StorageDraft => ({
  name: storage?.name ?? "",
  description: storage?.description ?? "",
  carrying: storage?.carrying ?? true,
  is_fixed_weight: storage?.is_fixed_weight ?? false,
  rarity_id: storage?.rarity_id ?? null,
});

const CreateStorageForm = () => {
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();
  const editingId = parseIdParam(storageId);

  return (
    <Page title={editingId === null ? "New container" : "Edit container"}>
      {editingId === null ? (
        <StorageForm initialStorage={null} />
      ) : (
        <EditStorageLoader storageId={editingId} />
      )}
    </Page>
  );
};

const EditStorageLoader = ({ storageId }: { storageId: number }) => {
  const storage = useContainer(storageId);

  if (storage.status !== "ready") {
    return (
      <QueryScreenState
        status={storage.status}
        errorMessage="Failed to load storage container"
        missingMessage="Storage container not found."
        onBack={returnToInventory}
      />
    );
  }

  return (
    <StorageForm
      key={storage.data.storage_location_id}
      initialStorage={storage.data}
    />
  );
};

interface StorageFormProps {
  initialStorage: Storage | null;
}

const StorageForm = ({ initialStorage }: StorageFormProps) => {
  const db = useDatabase();
  const character = useSelectedCharacter();
  const isEditing = initialStorage !== null;
  const storageCharacterId = initialStorage?.character_id ?? character.id;
  const rarities = useCharacterRarities(storageCharacterId);
  const { submitting, error, run } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const [draft, setDraft] = useState<StorageDraft>(() =>
    createInitialDraft(initialStorage),
  );
  const [weightText, setWeightText] = useState(
    initialStorage === null ? "0" : String(initialStorage.weight),
  );
  const [rarityExpanded, setRarityExpanded] = useState(false);

  const patch = (next: Partial<StorageDraft>) =>
    setDraft((prev) => ({ ...prev, ...next }));

  const adjustWeight = (delta: number) => {
    setWeightText((current) => stepDecimalText(current, delta));
  };

  const normalizedDescription = trimmedOrNull(draft.description);
  const initialDescription = trimmedOrNull(initialStorage?.description);
  const parsedWeight = parseNonNegative(weightText);

  const isDirty =
    initialStorage !== null &&
    (draft.name.trim() !== initialStorage.name ||
      normalizedDescription !== initialDescription ||
      parsedWeight !== initialStorage.weight ||
      draft.carrying !== initialStorage.carrying ||
      draft.is_fixed_weight !== initialStorage.is_fixed_weight ||
      draft.rarity_id !== initialStorage.rarity_id);

  const showRarity =
    rarities.rarities.length > 0 || draft.rarity_id !== null;

  const submit = () => {
    const trimmedName = draft.name.trim();
    if (trimmedName.length === 0 || (isEditing && !isDirty)) {
      return;
    }

    Keyboard.dismiss();

    const values: StorageInput & { weight: NonNegativeNumber } = {
      ...draft,
      name: trimmedName,
      description: normalizedDescription,
      weight: parsedWeight,
      character_id: initialStorage?.character_id ?? character.id,
      properties: initialStorage?.properties ?? null,
    };

    void run(async () => {
      if (initialStorage === null) {
        await createStorageContainer(db, values);
      } else {
        await updateStorageContainer(
          db,
          initialStorage.storage_location_id,
          values,
        );
      }
      returnToInventory();
    }, "Failed to save container.");
  };

  return (
    <PageScroll
      footer={
        <Button
          title={isEditing ? "Save" : "Create"}
          onPress={submit}
          testID={isEditing ? "save-storage-button" : "create-storage-button"}
          loading={submitting}
          disabled={
            submitting ||
            draft.name.trim().length === 0 ||
            (isEditing && !isDirty)
          }
          fullWidth
        />
      }
    >
      <NameDescriptionFields
        testIdPrefix="storage"
        name={draft.name}
        description={draft.description}
        onChangeName={(name) => patch({ name })}
        onChangeDescription={(description) => patch({ description })}
      />

      <Section label="Weight">
        <NumericInput
          label="Weight"
          value={weightText}
          testID="storage-weight-input"
          onChangeText={setWeightText}
          buttonDecrement={() => adjustWeight(-0.5)}
          buttonIncrement={() => adjustWeight(0.5)}
        />
      </Section>

      <Section label="Encumbrance">
        <DisclosureCard divided>
          <SwitchRow
            label="Carrying"
            description="Counts toward encumbrance"
            value={draft.carrying}
            onValueChange={(carrying) => patch({ carrying })}
            testID="carrying-toggle"
          />
          <SwitchRow
            label="Fixed weight"
            description="Ignores contents (e.g. extra-dimensional bag)"
            value={draft.is_fixed_weight}
            onValueChange={(is_fixed_weight) => patch({ is_fixed_weight })}
            testID="fixed-weight-toggle"
          />
        </DisclosureCard>
      </Section>

      {showRarity ? (
        <Section label="Optional details">
          <DisclosureCard>
            <RarityDisclosure
              rarities={rarities.rarities}
              selectedRarityId={draft.rarity_id}
              onChange={(rarity) =>
                patch({ rarity_id: rarity?.rarity_id ?? null })
              }
              isOpen={rarityExpanded}
              onToggle={() => {
                Keyboard.dismiss();
                setRarityExpanded((prev) => !prev);
              }}
              rowTestID="storage-rarity-row"
              testIdPrefix="storage-rarity"
            />
          </DisclosureCard>
        </Section>
      ) : null}

      <InlineError message={error} />
    </PageScroll>
  );
};

export default CreateStorageForm;
