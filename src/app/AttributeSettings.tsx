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
import {
  ATTRIBUTE_VALUE_TYPE_LABELS,
  ATTRIBUTE_VALUE_TYPE_OPTIONS,
} from "@/utils/attributes";
import { AntDesign } from "@expo/vector-icons";
import { ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";

const saveErrorMessage = (fallback: string) => (err: unknown) =>
  err instanceof AttributeValidationError ? err.message : fallback;

interface AttributeNameAndScopeFieldsProps {
  name: string;
  onChangeName: (name: string) => void;
  isGlobal: boolean;
  onChangeGlobal: (isGlobal: boolean) => void;
  onSubmit: () => void;
  /** Type field, rendered between the name and the scope toggle. */
  children: ReactNode;
}

const AttributeNameAndScopeFields = ({
  name,
  onChangeName,
  isGlobal,
  onChangeGlobal,
  onSubmit,
  children,
}: AttributeNameAndScopeFieldsProps) => (
  <>
    <Input
      placeholder="Attribute name"
      value={name}
      onChangeText={onChangeName}
      returnKeyType="done"
      onSubmitEditing={onSubmit}
      testID="attribute-name-input"
    />
    {children}
    <DisclosureCard>
      <SwitchRow
        label="All characters"
        description="Available across all characters"
        value={isGlobal}
        onValueChange={onChangeGlobal}
        testID="attribute-global-toggle"
      />
    </DisclosureCard>
  </>
);

const CreateAttributePanel = ({ characterId }: { characterId: number }) => {
  const db = useDatabase();
  const [name, setName] = useState("");
  const [valueType, setValueType] = useState<AttributeValueType>("boolean");
  const [isGlobal, setIsGlobal] = useState(false);
  const saveAction = useAsyncAction();
  const trimmed = name.trim();

  const handleSave = () => {
    if (trimmed.length === 0) {
      return;
    }
    void saveAction.run(async () => {
      await createAttributeDefinition(db, {
        characterId,
        name: trimmed,
        valueType,
        isGlobal,
      });
      setName("");
      setValueType("boolean");
      setIsGlobal(false);
    }, saveErrorMessage("Failed to create attribute."));
  };

  return (
    <Section label="New attribute" gap="sm">
      <AttributeNameAndScopeFields
        name={name}
        onChangeName={setName}
        isGlobal={isGlobal}
        onChangeGlobal={setIsGlobal}
        onSubmit={handleSave}
      >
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
      </AttributeNameAndScopeFields>
      <InlineError message={saveAction.error} />
      <Button
        title="Add Attribute"
        onPress={handleSave}
        loading={saveAction.submitting}
        disabled={saveAction.submitting || trimmed.length === 0}
        testID="attribute-save-button"
        fullWidth
      />
    </Section>
  );
};

interface EditAttributePanelProps {
  characterId: number;
  attribute: AttributeDefinition;
  onFinish: () => void;
}

const EditAttributePanel = ({
  characterId,
  attribute,
  onFinish,
}: EditAttributePanelProps) => {
  const db = useDatabase();
  const [name, setName] = useState(attribute.name);
  const [isGlobal, setIsGlobal] = useState(attribute.character_id === null);
  const saveAction = useAsyncAction();
  const trimmed = name.trim();

  const handleSave = () => {
    if (trimmed.length === 0) {
      return;
    }
    void saveAction.run(async () => {
      await updateAttributeDefinition(db, attribute.attribute_id, {
        characterId,
        name: trimmed,
        isGlobal,
      });
      onFinish();
    }, saveErrorMessage("Failed to update attribute."));
  };

  return (
    <Section label="Edit attribute" gap="sm">
      <AttributeNameAndScopeFields
        name={name}
        onChangeName={setName}
        isGlobal={isGlobal}
        onChangeGlobal={setIsGlobal}
        onSubmit={handleSave}
      >
        <ThemedText variant="caption">
          Type: {ATTRIBUTE_VALUE_TYPE_LABELS[attribute.value_type]}
        </ThemedText>
      </AttributeNameAndScopeFields>
      <InlineError message={saveAction.error} />
      <Button
        title="Save"
        onPress={handleSave}
        loading={saveAction.submitting}
        disabled={saveAction.submitting || trimmed.length === 0}
        testID="attribute-save-button"
        fullWidth
      />
      <Button
        title="Cancel"
        variant="secondary"
        onPress={onFinish}
        disabled={saveAction.submitting}
        testID="attribute-cancel-button"
        fullWidth
      />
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
      {editingAttribute === null ? (
        <CreateAttributePanel characterId={characterId} />
      ) : (
        <EditAttributePanel
          key={editingAttribute.attribute_id}
          characterId={characterId}
          attribute={editingAttribute}
          onFinish={() => setEditingAttributeId(null)}
        />
      )}

      <Section label="Attributes" gap="xs">
        {attributes.length === 0 ? (
          <EmptyState message="No attributes" showIcon={false} />
        ) : (
          <DisclosureCard divided>
            {attributes.map((attr) => {
              const typeText = ATTRIBUTE_VALUE_TYPE_LABELS[attr.value_type];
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
