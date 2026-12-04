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
import RowActionPill from "@/components/Basic/RowActionPill";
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
import { parseIdParam } from "@/utils/params";
import { parseClampedPositiveInt, parsePositiveInt } from "@/utils/numbers";
import { router, useLocalSearchParams } from "expo-router";
import { Fragment, ReactNode, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

const MAX_STAGED_QUANTITY = 999;
// Off-grid: a three-digit quantity field stays narrower than one control width.
const QTY_INPUT_WIDTH = 36;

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

interface StagedQuantityStepperProps {
  templateId: number;
  templateName: string;
  value: string;
  disabled: boolean;
  onChangeText: (text: string) => void;
  onBlur: () => void;
  onDecrement: () => void;
  onIncrement: () => void;
}

const StagedQuantityStepper: React.FC<StagedQuantityStepperProps> = ({
  templateId,
  templateName,
  value,
  disabled,
  onChangeText,
  onBlur,
  onDecrement,
  onIncrement,
}) => {
  const theme = useTheme();

  const stepButton = (
    label: string,
    accessibilityLabel: string,
    testID: string,
    onPress: () => void,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        paddingHorizontal: theme.spacing.xs,
        opacity: disabled
          ? theme.opacity.disabled
          : pressed
            ? theme.opacity.pressed
            : 1,
      })}
    >
      <ThemedText
        variant="caption"
        style={{ color: theme.colors.accent, fontWeight: "600" }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderRadius: theme.radius.full,
        borderWidth: 1,
        borderColor: theme.colors.accent,
        backgroundColor: theme.colors.surface,
        paddingHorizontal: theme.spacing.xs,
        paddingVertical: theme.spacing.xs,
      }}
    >
      {stepButton(
        "−",
        `Decrease ${templateName} quantity`,
        `library-qty-dec-${templateId}`,
        onDecrement,
      )}
      <Input
        accessibilityLabel={`${templateName} quantity`}
        keyboardType="number-pad"
        selectTextOnFocus
        testID={`library-qty-input-${templateId}`}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        style={{
          width: QTY_INPUT_WIDTH,
          paddingVertical: 0,
          paddingHorizontal: 0,
          borderWidth: 0,
          backgroundColor: "transparent",
          textAlign: "center",
          ...theme.type.caption,
          color: theme.colors.text,
          fontWeight: "600",
          includeFontPadding: false,
        }}
      />
      {stepButton(
        "+",
        `Increase ${templateName} quantity`,
        `library-qty-inc-${templateId}`,
        onIncrement,
      )}
    </View>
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
  // Raw text per template so clearing the field while retyping keeps the stepper open.
  const [staged, setStaged] = useState<Record<number, string>>({});
  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const containerId = resolveSelectedContainerId(
    containerList,
    selectedContainerId,
  );

  const busy = action.submitting;

  const stagedEntries: StagedTemplateAdd[] = Object.entries(staged).flatMap(
    ([key, raw]) => {
      if (parsePositiveInt(raw) === null) {
        return [];
      }
      return [
        {
          templateId: Number(key),
          quantity: parseClampedPositiveInt(raw, MAX_STAGED_QUANTITY),
        },
      ];
    },
  );
  const totalStaged = stagedEntries.reduce(
    (total, entry) => total + entry.quantity,
    0,
  );

  const setTemplateQty = (templateId: number, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "").slice(0, 3);
    setStaged((prev) => ({ ...prev, [templateId]: digits }));
  };

  const commitTemplateQty = (templateId: number, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "");
    const quantity = digits.length === 0 ? 0 : Number.parseInt(digits, 10);
    setStaged((prev) => {
      // A stale blur (e.g. the stepper unmounted after `-` cleared it) must not
      // resurrect the key.
      if (prev[templateId] !== raw) {
        return prev;
      }
      const next = { ...prev };
      if (quantity < 1) {
        delete next[templateId];
      } else {
        next[templateId] = String(Math.min(quantity, MAX_STAGED_QUANTITY));
      }
      return next;
    });
  };

  const stepTemplateQty = (templateId: number, delta: number) => {
    setStaged((prev) => {
      const currentRaw = prev[templateId];
      const current =
        currentRaw === undefined ? 0 : Number.parseInt(currentRaw, 10) || 0;
      const next = Math.min(Math.max(current + delta, 0), MAX_STAGED_QUANTITY);
      const rest = { ...prev };
      if (next <= 0) {
        delete rest[templateId];
      } else {
        rest[templateId] = String(next);
      }
      return rest;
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

  let content: ReactNode;

  if (templates.error !== undefined) {
    content = (
      <ScreenState
        kind="message"
        message="Failed to load templates"
        actionLabel="Back"
        onAction={() => router.back()}
      />
    );
  } else if (!templates.isReady) {
    content = <ScreenState kind="loading" />;
  } else {
    content = (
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
              const stagedQty = staged[template.template_id];

              return (
                <Fragment key={template.template_id}>
                  {index > 0 ? <CardDivider /> : null}
                  <LibraryTemplateRow
                    template={template}
                    showWeight={weightTracking}
                    testID={`library-pick-template-${template.template_id}`}
                    onPress={() => openTemplate(template)}
                    trailing={
                      stagedQty === undefined ? (
                        <RowActionPill
                          label="+"
                          accessibilityLabel={`Stage ${template.name}`}
                          disabled={busy || containerId === null}
                          testID={`library-quick-add-${template.template_id}`}
                          onPress={() =>
                            stepTemplateQty(template.template_id, 1)
                          }
                        />
                      ) : (
                        <StagedQuantityStepper
                          templateId={template.template_id}
                          templateName={template.name}
                          value={stagedQty}
                          disabled={busy}
                          onChangeText={(text) =>
                            setTemplateQty(template.template_id, text)
                          }
                          onBlur={() =>
                            commitTemplateQty(template.template_id, stagedQty)
                          }
                          onDecrement={() =>
                            stepTemplateQty(template.template_id, -1)
                          }
                          onIncrement={() =>
                            stepTemplateQty(template.template_id, 1)
                          }
                        />
                      )
                    }
                  />
                </Fragment>
              );
            })}
          </DisclosureCard>
        ) : null}

        {action.error !== null ? (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {action.error}
          </ThemedText>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="Add item" />
      {content}
      {templates.isReady && templates.error === undefined ? (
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
      ) : null}
    </View>
  );
};

export default AddFromLibrary;
