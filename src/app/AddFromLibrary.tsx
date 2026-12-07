import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import FormFooter from "@/components/Basic/FormFooter";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import ScreenState from "@/components/Basic/ScreenState";
import { InlineError } from "@/components/Basic/ThemedText";
import ContainerPicker from "@/components/ContainerPicker";
import LibraryTemplateRow from "@/components/LibraryTemplateRow";
import { useDatabase } from "@/db/DatabaseProvider";
import { addTemplatesToContainer } from "@/db/repositories";
import type { StagedTemplateAdd } from "@/db/repositories/itemTemplates";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { resolveContainerId } from "@/utils/containers";
import {
  filterItemTemplates,
  findItemTemplateByName,
} from "@/utils/itemTemplates";
import { dismissToInventory, openItemForm } from "@/utils/navigation";
import { parsePositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { formatCount } from "@/utils/text";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

const MAX_STAGED_QUANTITY = 999;
const MAX_STAGED_QUANTITY_DIGITS = String(MAX_STAGED_QUANTITY).length;

/** Digits already in the staging map, defaulting to 0 for blank entries. */
const parseStagedQty = (raw: string): number => Number.parseInt(raw, 10) || 0;

const AddFromLibrary = () => {
  const character = useSelectedCharacter();
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();
  return (
    <AddFromLibraryBody
      key={character.id}
      characterId={character.id}
      storageId={parseIdParam(storageId) ?? undefined}
    />
  );
};

const AddFromLibraryBody = ({
  characterId,
  storageId,
}: {
  characterId: number;
  storageId?: number;
}) => {
  const theme = useTheme();
  const db = useDatabase();

  const templates = useItemTemplates();
  const containerList = useCharacterContainers(characterId).data;
  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready"
      ? characterQuery.data.weight_tracking
      : true;

  const [query, setQuery] = useState("");
  const [selectedContainerId, setSelectedContainerId] = useState<number | null>(
    storageId ?? null,
  );
  // Per-template quantity text ("0" omitted); cleared fields stay editable while focused.
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const containerId = resolveContainerId(containerList, selectedContainerId);
  const busy = action.submitting;

  const stagedEntries: StagedTemplateAdd[] = Object.entries(quantities).flatMap(
    ([key, raw]) => {
      const quantity = parsePositiveInt(raw);
      return quantity === null ? [] : [{ templateId: Number(key), quantity }];
    },
  );
  const totalStaged = stagedEntries.reduce(
    (sum, entry) => sum + entry.quantity,
    0,
  );

  const setQtyText = (templateId: number, raw: string) =>
    setQuantities((prev) => ({
      ...prev,
      [templateId]: raw
        .replace(/[^0-9]/g, "")
        .slice(0, MAX_STAGED_QUANTITY_DIGITS),
    }));

  const stepQty = (templateId: number, delta: number) => {
    setQuantities((prev) => {
      const current = parseStagedQty(prev[templateId] ?? "0");
      const next = Math.min(Math.max(current + delta, 0), MAX_STAGED_QUANTITY);
      if (next === 0) {
        const rest = { ...prev };
        delete rest[templateId];
        return rest;
      }
      return { ...prev, [templateId]: String(next) };
    });
  };

  const trimmedQuery = query.trim();
  const hasExactMatch =
    findItemTemplateByName(templates.data, trimmedQuery) !== undefined;
  const showCreateRow = trimmedQuery.length > 0 && !hasExactMatch;
  const filteredTemplates = filterItemTemplates(templates.data, query);

  const openCustom = () =>
    openItemForm({
      storageId: containerId ?? undefined,
      initialName: trimmedQuery.length > 0 ? trimmedQuery : undefined,
    });

  const openTemplate = (template: ItemTemplate) =>
    openItemForm({
      templateId: template.template_id,
      storageId: containerId ?? undefined,
    });

  const handleConfirmAdd = () => {
    if (containerId === null || stagedEntries.length === 0) {
      return;
    }
    void action.run(async () => {
      await addTemplatesToContainer(db, {
        characterId,
        storageLocationId: containerId,
        entries: stagedEntries,
      });
      dismissToInventory();
    }, "Failed to add items.");
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="Add item" />

      {templates.error !== undefined ? (
        <ScreenState
          kind="message"
          message="Failed to load templates"
          actionLabel="Back"
          onAction={() => router.back()}
        />
      ) : !templates.isReady ? (
        <ScreenState kind="loading" />
      ) : (
        <>
          <ScrollView
            style={{ flex: 1 }}
            contentInsetAdjustmentBehavior="automatic"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: theme.spacing.md,
              gap: theme.spacing.md,
            }}
          >
            <Input
              placeholder="Search library or type name"
              testID="add-library-search-input"
              value={query}
              onChangeText={setQuery}
            />

            {containerList.length > 0 ? (
              <Section label="Container">
                <ContainerPicker
                  containers={containerList}
                  selectedId={containerId}
                  onSelect={setSelectedContainerId}
                  testIdPrefix="library-container-chip"
                />
              </Section>
            ) : null}

            {templates.data.length === 0 ? (
              <EmptyState message="No templates" showIcon={false} />
            ) : (
              <>
                {showCreateRow ? (
                  <Button
                    title={`Create "${trimmedQuery}"`}
                    variant="secondary"
                    size="sm"
                    onPress={openCustom}
                    testID="library-create-named-button"
                    fullWidth
                  />
                ) : null}
                {filteredTemplates.length > 0 ? (
                  <DisclosureCard divided>
                    {filteredTemplates.map((template) => {
                      const rawValue = quantities[template.template_id] ?? "0";
                      const qty = parseStagedQty(rawValue);
                      return (
                        <LibraryTemplateRow
                          key={template.template_id}
                          template={template}
                          showWeight={weightTracking}
                          testID={`library-pick-template-${template.template_id}`}
                          onPress={() => openTemplate(template)}
                          trailing={
                            <NumericInput
                              compact
                              active={qty > 0}
                              decrementDisabled={busy || qty === 0}
                              editable={!busy && containerId !== null}
                              selectTextOnFocus
                              keyboardType="number-pad"
                              value={rawValue}
                              accessibilityLabel={`${template.name} quantity`}
                              testID={`library-qty-input-${template.template_id}`}
                              decrementTestID={`library-qty-dec-${template.template_id}`}
                              incrementTestID={`library-qty-inc-${template.template_id}`}
                              decrementAccessibilityLabel={`Decrease ${template.name} quantity`}
                              incrementAccessibilityLabel={`Increase ${template.name} quantity`}
                              onChangeText={(text) =>
                                setQtyText(template.template_id, text)
                              }
                              onBlur={() => stepQty(template.template_id, 0)}
                              buttonDecrement={() =>
                                stepQty(template.template_id, -1)
                              }
                              buttonIncrement={() =>
                                stepQty(template.template_id, 1)
                              }
                            />
                          }
                        />
                      );
                    })}
                  </DisclosureCard>
                ) : null}
              </>
            )}

            <InlineError message={action.error} />
          </ScrollView>

          <FormFooter>
            {totalStaged > 0 ? (
              <Button
                title={`Add ${formatCount(totalStaged, "item")}`}
                testID="library-add-confirm-button"
                loading={busy}
                disabled={busy || containerId === null}
                onPress={handleConfirmAdd}
                fullWidth
              />
            ) : (
              <Button
                title="New custom item"
                variant="secondary"
                testID="add-custom-item-button"
                disabled={busy}
                onPress={openCustom}
                fullWidth
              />
            )}
          </FormFooter>
        </>
      )}
    </View>
  );
};

export default AddFromLibrary;
