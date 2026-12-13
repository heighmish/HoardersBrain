import {
  Disclosure,
  DisclosureCard,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ListRow from "@/components/Basic/ListRow";
import ThemedText from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import type { AttributeDefinition } from "@/db/schema";
import {
  AttributeValue,
  buildItemPropertiesPayload,
  formatAttributesSummary,
  itemHasActiveAttribute,
} from "@/utils/attributes";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

interface NumberAttributeFieldProps {
  definition: AttributeDefinition;
  value: AttributeValue | null | undefined;
  onChange: (attributeId: number, value: AttributeValue | null) => void;
}

const NumberAttributeField = ({
  definition,
  value,
  onChange,
}: NumberAttributeFieldProps) => {
  const [draftText, setDraftText] = useState<string | null>(null);
  const displayText =
    draftText ?? (typeof value === "number" ? String(value) : "");

  const handleChangeText = (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      setDraftText(null);
      onChange(definition.attribute_id, null);
      return;
    }

    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      const normalized = parsed === 0 ? 0 : parsed;
      setDraftText(String(normalized) === text ? null : text);
      onChange(definition.attribute_id, normalized);
      return;
    }

    setDraftText(text);
    onChange(definition.attribute_id, null);
  };

  return (
    <View style={styles.fieldGroup}>
      <ThemedText variant="caption">{definition.name}</ThemedText>
      <Input
        variant="inset"
        keyboardType="decimal-pad"
        placeholder="0"
        accessibilityLabel={definition.name}
        value={displayText}
        onChangeText={handleChangeText}
        onBlur={() => setDraftText(null)}
        testID={`item-attr-input-${definition.attribute_id}`}
      />
    </View>
  );
};

interface AttributeFieldsProps {
  definitions: readonly AttributeDefinition[];
  values: Readonly<Record<number, AttributeValue | null>>;
  onChange: (attributeId: number, value: AttributeValue | null) => void;
  isOpen: boolean;
  onToggle: () => void;
}

const AttributeFields = ({
  definitions,
  values,
  onChange,
  isOpen,
  onToggle,
}: AttributeFieldsProps) => {
  const payload = buildItemPropertiesPayload(values, definitions);
  const summary = formatAttributesSummary(payload, definitions);
  const highlighted = definitions.some((definition) =>
    itemHasActiveAttribute(payload, definition),
  );

  return (
    <Disclosure
      label="Attributes"
      summary={summary}
      highlighted={highlighted}
      isOpen={isOpen}
      onToggle={onToggle}
      testID="item-attributes-row"
    >
      {definitions.length === 0 ? (
        <DisclosureCard background="background">
          <ListRow
            title="Manage attributes"
            showChevron
            onPress={() => router.push("/AttributeSettings")}
            testID="item-manage-attributes-row"
          />
        </DisclosureCard>
      ) : (
        definitions.map((definition) => {
          const current = values[definition.attribute_id];

          if (definition.value_type === "boolean") {
            return (
              <SwitchRow
                key={definition.attribute_id}
                flush
                label={definition.name}
                value={current === true}
                onValueChange={(enabled) =>
                  onChange(definition.attribute_id, enabled ? true : null)
                }
                testID={`item-attr-switch-${definition.attribute_id}`}
              />
            );
          }

          if (definition.value_type === "number") {
            return (
              <NumberAttributeField
                key={definition.attribute_id}
                definition={definition}
                value={current}
                onChange={onChange}
              />
            );
          }

          return (
            <View key={definition.attribute_id} style={styles.fieldGroup}>
              <ThemedText variant="caption">{definition.name}</ThemedText>
              <Input
                variant="inset"
                placeholder={definition.name}
                accessibilityLabel={definition.name}
                value={typeof current === "string" ? current : ""}
                onChangeText={(text) =>
                  onChange(
                    definition.attribute_id,
                    text.length > 0 ? text : null,
                  )
                }
                testID={`item-attr-input-${definition.attribute_id}`}
              />
            </View>
          );
        })
      )}
    </Disclosure>
  );
};

const styles = StyleSheet.create({
  fieldGroup: {
    gap: spacing.xs,
  },
});

export default AttributeFields;
