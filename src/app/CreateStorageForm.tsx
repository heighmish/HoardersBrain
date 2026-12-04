import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureBody,
  DisclosureCard,
  DisclosureRow,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import Input, { InputRef } from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import { InlineError } from "@/components/Basic/ThemedText";
import RarityPicker from "@/components/RarityPicker";
import { spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  createStorageContainer,
  StorageInput,
  updateStorageContainer,
} from "@/db/repositories";
import type { Storage } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useContainer } from "@/hooks/useContainer";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { returnToInventory } from "@/utils/navigation";
import { parseNonNegative, stepDecimalText } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

const CreateStorageForm = () => {
  const { colors } = useTheme();
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();
  const editingId = parseIdParam(storageId);

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <AppHeader
        title={editingId === null ? "New container" : "Edit container"}
      />
      {editingId === null ? (
        <StorageForm initialStorage={null} />
      ) : (
        <EditStorageLoader storageId={editingId} />
      )}
    </View>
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
  const descriptionRef = useRef<InputRef>(null);
  const isEditing = initialStorage !== null;
  const { submitting, error, run } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const [storageInput, setStorageInput] = useState<StorageInput>({
    name: initialStorage?.name ?? "",
    description: initialStorage?.description ?? null,
    carrying: initialStorage?.carrying ?? true,
    rarity: initialStorage?.rarity ?? "Common",
    character_id: initialStorage?.character_id ?? character.id,
    is_fixed_weight: initialStorage?.is_fixed_weight ?? false,
    properties: initialStorage?.properties ?? null,
  });

  const [weightText, setWeightText] = useState(
    initialStorage === null ? "0" : String(initialStorage.weight),
  );
  const [rarityExpanded, setRarityExpanded] = useState(false);

  const adjustWeight = (delta: number) => {
    setWeightText((current) => stepDecimalText(current, delta));
  };

  const normalizedDescription =
    (storageInput.description?.trim() ?? "") || null;
  const initialDescription =
    initialStorage === null
      ? null
      : (initialStorage.description?.trim() ?? "") || null;
  const parsedWeight = parseNonNegative(weightText);

  const isDirty =
    initialStorage !== null &&
    (storageInput.name.trim() !== initialStorage.name ||
      normalizedDescription !== initialDescription ||
      parsedWeight !== initialStorage.weight ||
      storageInput.carrying !== initialStorage.carrying ||
      storageInput.is_fixed_weight !== initialStorage.is_fixed_weight ||
      storageInput.rarity !== initialStorage.rarity);

  const submit = () => {
    const trimmedName = storageInput.name.trim();
    if (trimmedName.length === 0 || (isEditing && !isDirty)) {
      return;
    }

    Keyboard.dismiss();

    const values = {
      ...storageInput,
      name: trimmedName,
      description: normalizedDescription,
      weight: parsedWeight,
    };

    run(async () => {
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
    <View style={styles.flex}>
      <KeyboardAwareScrollView
        style={styles.flex}
        bottomOffset={FORM_FOOTER_OFFSET}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.fieldGroup}>
          <Input
            placeholder="Name"
            value={storageInput.name}
            testID="storage-name-input"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => descriptionRef.current?.focus()}
            onChangeText={(text) =>
              setStorageInput((prev) => ({ ...prev, name: text }))
            }
          />
          <Input
            ref={descriptionRef}
            placeholder="Description"
            value={storageInput.description ?? ""}
            testID="storage-description-input"
            returnKeyType="done"
            onChangeText={(text) =>
              setStorageInput((prev) => ({ ...prev, description: text }))
            }
          />
        </View>

        <View style={styles.sectionGroup}>
          <SectionLabel label="Weight" />
          <NumericInput
            label="Weight"
            value={weightText}
            testID="storage-weight-input"
            onChangeText={setWeightText}
            buttonDecrement={() => adjustWeight(-0.5)}
            buttonIncrement={() => adjustWeight(0.5)}
          />
        </View>

        <View style={styles.sectionGroup}>
          <SectionLabel label="Encumbrance" />
          <DisclosureCard>
            <SwitchRow
              label="Carrying"
              description="Counts toward encumbrance"
              value={storageInput.carrying}
              onValueChange={(value) =>
                setStorageInput((prev) => ({
                  ...prev,
                  carrying: value,
                }))
              }
              switchTestID="carrying-toggle"
            />

            <CardDivider />

            <SwitchRow
              label="Fixed weight"
              description="Ignores contents (e.g. Bag of Holding)"
              value={storageInput.is_fixed_weight}
              onValueChange={(value) =>
                setStorageInput((prev) => ({
                  ...prev,
                  is_fixed_weight: value,
                }))
              }
              switchTestID="fixed-weight-toggle"
            />
          </DisclosureCard>
        </View>

        <View style={styles.sectionGroup}>
          <SectionLabel label="Optional details" />
          <DisclosureCard>
            <DisclosureRow
              label="Rarity"
              summary={storageInput.rarity}
              highlighted={storageInput.rarity !== "Common"}
              isOpen={rarityExpanded}
              onPress={() => {
                Keyboard.dismiss();
                setRarityExpanded((prev) => !prev);
              }}
              testID="storage-rarity-row"
            />
            {rarityExpanded ? (
              <DisclosureBody gap="none">
                <RarityPicker
                  value={storageInput.rarity}
                  onChange={(rarity) =>
                    setStorageInput((prev) => ({
                      ...prev,
                      rarity,
                    }))
                  }
                  testIdPrefix="storage-rarity"
                />
              </DisclosureBody>
            ) : null}
          </DisclosureCard>
        </View>

        <InlineError message={error} />
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title={isEditing ? "Save" : "Create"}
          onPress={submit}
          testID={isEditing ? "save-storage-button" : "create-storage-button"}
          loading={submitting}
          disabled={
            submitting ||
            storageInput.name.trim().length === 0 ||
            (isEditing && !isDirty)
          }
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  sectionGroup: {
    gap: spacing.xs,
  },
});

export default CreateStorageForm;
