import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  CardActionRow,
  CardDivider,
  DisclosureCard,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import FormFooter from "@/components/Basic/FormFooter";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import {
  ContainerChipPicker,
  resolveSelectedContainerId,
} from "@/components/ContainerChipPicker";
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
import { filterItemTemplates } from "@/utils/itemTemplates";
import { dismissToInventory } from "@/utils/navigation";
import { parseClampedPositiveInt, parsePositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment, useState } from "react";
import { ScrollView, View } from "react-native";

const MAX_STAGED_QUANTITY = 999;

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

interface AddFromLibraryBodyProps {
  characterId: number;
  storageId?: number;
}

const AddFromLibraryBody = ({
  characterId,
  storageId,
}: AddFromLibraryBodyProps) => {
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

  const containerId = resolveSelectedContainerId(
    containerList,
    selectedContainerId,
  );
  const busy = action.submitting;

  const stagedEntries: StagedTemplateAdd[] = Object.entries(quantities).flatMap(
    ([key, raw]) =>
      parsePositiveInt(raw) === null
        ? []
        : [
            {
              templateId: Number(key),
              quantity: parseClampedPositiveInt(raw, MAX_STAGED_QUANTITY),
            },
          ],
  );
  const totalStaged = stagedEntries.reduce(
    (sum, entry) => sum + entry.quantity,
    0,
  );

  const setQtyText = (templateId: number, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "").slice(0, 3);
    setQuantities((prev) => ({ ...prev, [templateId]: digits }));
  };

  const stepQty = (templateId: number, delta: number) => {
    setQuantities((prev) => {
      const current = Number.parseInt(prev[templateId] ?? "0", 10) || 0;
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
  const hasExactMatch = templates.data.some(
    (template) =>
      template.name.trim().toLowerCase() === trimmedQuery.toLowerCase(),
  );
  const showCreateRow = trimmedQuery.length > 0 && !hasExactMatch;
  const filteredTemplates = filterItemTemplates(templates.data, query);
  const storageParam = containerId !== null ? String(containerId) : undefined;

  const openCustom = () => {
    router.push({
      pathname: "/CreateItemForm",
      params: {
        storageId: storageParam,
        initialName: trimmedQuery.length > 0 ? trimmedQuery : undefined,
      },
    });
  };

  const openTemplate = (template: ItemTemplate) => {
    router.push({
      pathname: "/CreateItemForm",
      params: {
        templateId: String(template.template_id),
        storageId: storageParam,
      },
    });
  };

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
              <View style={{ gap: theme.spacing.xs }}>
                <SectionLabel label="Container" />
                <ContainerChipPicker
                  containers={containerList}
                  selectedId={containerId}
                  onSelect={setSelectedContainerId}
                  testIdPrefix="library-container-chip"
                />
              </View>
            ) : null}

            {templates.data.length === 0 ? (
              <ThemedText variant="subhead">No templates</ThemedText>
            ) : showCreateRow || filteredTemplates.length > 0 ? (
              <DisclosureCard>
                {showCreateRow ? (
                  <>
                    <CardActionRow
                      label={`+ Create "${trimmedQuery}"`}
                      tone="accent"
                      onPress={openCustom}
                      testID="library-create-named-button"
                    />
                    {filteredTemplates.length > 0 ? <CardDivider /> : null}
                  </>
                ) : null}
                {filteredTemplates.map((template, index) => {
                  const rawValue = quantities[template.template_id] ?? "0";
                  const qty = Number.parseInt(rawValue, 10) || 0;

                  return (
                    <Fragment key={template.template_id}>
                      {index > 0 ? <CardDivider /> : null}
                      <LibraryTemplateRow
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
                    </Fragment>
                  );
                })}
              </DisclosureCard>
            ) : null}

            {action.error !== null ? (
              <ThemedText
                variant="caption"
                style={{ color: theme.colors.error }}
              >
                {action.error}
              </ThemedText>
            ) : null}
          </ScrollView>

          <FormFooter>
            {totalStaged > 0 ? (
              <Button
                title={
                  totalStaged === 1 ? "Add 1 item" : `Add ${totalStaged} items`
                }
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
