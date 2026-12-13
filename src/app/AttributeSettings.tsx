import { ChipRadioGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import IconButton from "@/components/Basic/IconButton";
import Input from "@/components/Basic/Input";
import ListRow from "@/components/Basic/ListRow";
import { Page, PageScroll } from "@/components/Basic/Page";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  AttributeValidationError,
  createAttributeDefinition,
  softDeleteAttributeDefinition,
  updateAttributeDefinition,
} from "@/db/repositories/attributes";
import type { AttributeDefinition, AttributeValueType } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterAttributes } from "@/hooks/useCharacterAttributes";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { ATTRIBUTE_VALUE_TYPE_OPTIONS } from "@/utils/attributes";
import { AntDesign } from "@expo/vector-icons";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

const valueTypeLabel = (valueType: AttributeValueType): string =>
  ATTRIBUTE_VALUE_TYPE_OPTIONS.find((option) => option.value === valueType)
    ?.label ?? valueType;

interface AttributeEditorProps {
  characterId: number;
  initialAttribute: AttributeDefinition | null;
  onFinishEdit: () => void;
}

const AttributeEditor = ({
  characterId,
  initialAttribute,
  onFinishEdit,
}: AttributeEditorProps) => {
  const db = useDatabase();
  const isEditing = initialAttribute !== null;

  const [name, setName] = useState(initialAttribute?.name ?? "");
  const [valueType, setValueType] = useState<AttributeValueType>(
    initialAttribute?.value_type ?? "boolean",
  );
  const [isGlobal, setIsGlobal] = useState(
    initialAttribute !== null ? initialAttribute.character_id === null : false,
  );
  const saveAction = useAsyncAction();

  const handleSave = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      return;
    }

    void saveAction.run(
      async () => {
        if (initialAttribute !== null) {
          await updateAttributeDefinition(db, initialAttribute.attribute_id, {
            characterId,
            name: trimmed,
            isGlobal,
          });
          onFinishEdit();
        } else {
          await createAttributeDefinition(db, {
            characterId,
            name: trimmed,
            valueType,
            isGlobal,
          });
          setName("");
          setValueType("boolean");
          setIsGlobal(false);
        }
      },
      (err) =>
        err instanceof AttributeValidationError
          ? err.message
          : isEditing
            ? "Failed to update attribute."
            : "Failed to create attribute.",
    );
  };

  return (
    <Section label={isEditing ? "Edit attribute" : "New attribute"} gap="sm">
      <Input
        placeholder="Attribute name"
        value={name}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={handleSave}
        testID="attribute-name-input"
      />

      {isEditing ? (
        <ThemedText variant="caption">
          Type: {valueTypeLabel(initialAttribute.value_type)}
        </ThemedText>
      ) : (
        <View style={styles.typeGroup}>
          <ThemedText variant="caption">Type</ThemedText>
          <ChipRadioGroup
            options={ATTRIBUTE_VALUE_TYPE_OPTIONS}
            value={valueType}
            onChange={setValueType}
            accessibilityLabel="Attribute type"
            testIdPrefix="attribute-type"
          />
        </View>
      )}

      <DisclosureCard>
        <SwitchRow
          label="All characters"
          description="Available across all characters"
          value={isGlobal}
          onValueChange={setIsGlobal}
          testID="attribute-global-toggle"
        />
      </DisclosureCard>

      <InlineError message={saveAction.error} />

      <Button
        title={isEditing ? "Save" : "Add Attribute"}
        onPress={handleSave}
        loading={saveAction.submitting}
        disabled={saveAction.submitting || name.trim().length === 0}
        testID="attribute-save-button"
        fullWidth
      />

      {isEditing ? (
        <Button
          title="Cancel"
          variant="secondary"
          onPress={onFinishEdit}
          disabled={saveAction.submitting}
          testID="attribute-cancel-button"
          fullWidth
        />
      ) : null}
    </Section>
  );
};

const AttributeSettingsBody = ({ characterId }: { characterId: number }) => {
  const theme = useTheme();
  const db = useDatabase();
  const attributes = useCharacterAttributes(characterId);
  const [editingAttributeId, setEditingAttributeId] = useState<number | null>(
    null,
  );
  const deleteAction = useAsyncAction();

  const editingAttribute =
    editingAttributeId === null
      ? null
      : (attributes.find((attr) => attr.attribute_id === editingAttributeId) ??
        null);

  const handleDelete = (attributeId: number) => {
    void deleteAction.run(async () => {
      await softDeleteAttributeDefinition(db, attributeId);
      if (editingAttributeId === attributeId) {
        setEditingAttributeId(null);
      }
    }, "Failed to delete attribute.");
  };

  return (
    <PageScroll gap="lg">
      <AttributeEditor
        key={
          editingAttribute !== null
            ? `edit-${editingAttribute.attribute_id}`
            : "create"
        }
        characterId={characterId}
        initialAttribute={editingAttribute}
        onFinishEdit={() => setEditingAttributeId(null)}
      />

      <Section label="Attributes" gap="xs">
        {attributes.length === 0 ? (
          <EmptyState message="No attributes" showIcon={false} />
        ) : (
          <DisclosureCard divided>
            {attributes.map((attr) => {
              const typeText = valueTypeLabel(attr.value_type);
              const subtitle =
                attr.character_id === null
                  ? `${typeText} · All characters`
                  : typeText;
              const isSelectedForEdit =
                editingAttribute?.attribute_id === attr.attribute_id;

              return (
                <ListRow
                  key={attr.attribute_id}
                  title={attr.name}
                  subtitle={subtitle}
                  testID={`attribute-row-${attr.attribute_id}`}
                  trailing={
                    <View style={styles.rowActions}>
                      <IconButton
                        accessibilityLabel={`Edit ${attr.name}`}
                        disabled={deleteAction.submitting}
                        onPress={() =>
                          setEditingAttributeId(
                            isSelectedForEdit ? null : attr.attribute_id,
                          )
                        }
                        testID={`attribute-edit-${attr.attribute_id}`}
                      >
                        <AntDesign
                          name="edit"
                          size={theme.layout.icon.md}
                          color={
                            isSelectedForEdit
                              ? theme.colors.accent
                              : theme.colors.textMuted
                          }
                        />
                      </IconButton>
                      <IconButton
                        accessibilityLabel={`Delete ${attr.name}`}
                        disabled={deleteAction.submitting}
                        onPress={() => handleDelete(attr.attribute_id)}
                        testID={`attribute-delete-${attr.attribute_id}`}
                      >
                        <AntDesign
                          name="close"
                          size={theme.layout.icon.md}
                          color={theme.colors.textMuted}
                        />
                      </IconButton>
                    </View>
                  }
                />
              );
            })}
          </DisclosureCard>
        )}
      </Section>

      <InlineError message={deleteAction.error} />
    </PageScroll>
  );
};

const AttributeSettings = () => {
  const character = useSelectedCharacter();

  return (
    <Page title="Attributes">
      <AttributeSettingsBody key={character.id} characterId={character.id} />
    </Page>
  );
};

const styles = StyleSheet.create({
  typeGroup: {
    gap: spacing.xs,
  },
  rowActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
});

export default AttributeSettings;
