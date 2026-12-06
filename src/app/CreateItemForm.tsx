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
import ScreenState, { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import ContainerPicker from "@/components/ContainerPicker";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import RarityPicker from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import ItemAcquisitionSection, {
  ACQUISITION_OPTIONS,
  AcquisitionChoice,
  AcquisitionState,
  BoughtAcquisition,
  selectAcquisitionChoice,
} from "@/components/item-form/ItemAcquisitionSection";
import { Rarity } from "@/constants/databaseTypes";
import { spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  createItem,
  deleteItemTemplate,
  ItemAcquisition,
  saveItemTemplate,
} from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItemTemplate, useItemTemplates } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToBase,
  CoinDenomination,
  CoinPurse,
  CurrencySystem,
} from "@/utils/currency";
import {
  findItemTemplateByName,
  getTemplateMatchStatus,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { dismissToInventory, returnToInventory } from "@/utils/navigation";
import {
  parseClampedPositiveInt,
  parseNonNegative,
  parseOptionalNonNegative,
  ZERO,
} from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection = "value" | "acquisition" | "rarity" | null;

interface ItemDraft {
  name: string;
  description: string;
  rarity: Rarity;
  weightText: string;
  quantityText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
}

interface ItemFormBodyProps {
  characterId: number;
  storageId?: number;
  isTemplate: boolean;
  initialTemplate: ItemTemplate | null;
  initialName: string;
}

// A template priced in a coin this character doesn't have keeps no price:
// relabelling the number with another coin would misstate it.
const findActiveCurrency = (
  template: ItemTemplate | null,
  system: CurrencySystem,
): CoinDenomination | null => {
  const templateCurrency = template?.value_currency;
  if (templateCurrency === null || templateCurrency === undefined) {
    return null;
  }
  const active = system.definitions.find(
    (definition) =>
      definition.abbreviation.toLowerCase() === templateCurrency.toLowerCase(),
  );
  return active?.abbreviation ?? null;
};

const createInitialDraft = (
  template: ItemTemplate | null,
  initialName: string,
  system: CurrencySystem,
  isTemplate: boolean,
): ItemDraft => {
  // Templates are shared by every character, so editing one keeps its own
  // price and coin even when the active character has no such coin.
  const activeCurrency = isTemplate
    ? (template?.value_currency ?? null)
    : findActiveCurrency(template, system);
  return {
    name: template?.name ?? initialName,
    description: template?.description ?? "",
    rarity: template?.rarity ?? "Common",
    weightText: String(template?.weight ?? 1),
    quantityText: "1",
    valueText:
      template?.value == null || activeCurrency === null
        ? ""
        : String(template.value),
    valueCurrency: activeCurrency ?? system.primaryDenomination,
  };
};

const leaveTemplateForm = () => {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace("/ItemLibrary");
};

const CreateItemForm = () => {
  const { colors } = useTheme();
  const character = useSelectedCharacter();
  const {
    storageId: rawStorageId,
    templateId: rawTemplateId,
    initialName = "",
    mode,
  } = useLocalSearchParams<{
    storageId?: string;
    templateId?: string;
    initialName?: string;
    mode?: string;
  }>();
  const isTemplate = mode === "template";
  const templateId = parseIdParam(rawTemplateId);
  const storageId = parseIdParam(rawStorageId) ?? undefined;
  const title = isTemplate
    ? templateId === null
      ? "New template"
      : "Edit template"
    : "New item";

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <AppHeader title={title} />
      {templateId === null ? (
        <ItemFormBody
          key={`${character.id}-${isTemplate}-${initialName}`}
          characterId={character.id}
          storageId={storageId}
          isTemplate={isTemplate}
          initialTemplate={null}
          initialName={initialName}
        />
      ) : (
        <TemplateLoader
          key={`${character.id}-${templateId}`}
          characterId={character.id}
          storageId={storageId}
          templateId={templateId}
          isTemplate={isTemplate}
        />
      )}
    </View>
  );
};

const TemplateLoader = ({
  characterId,
  storageId,
  templateId,
  isTemplate,
}: {
  characterId: number;
  storageId?: number;
  templateId: number;
  isTemplate: boolean;
}) => {
  const template = useItemTemplate(templateId);
  if (template.status !== "ready") {
    return (
      <QueryScreenState
        status={template.status}
        errorMessage="Failed to load template"
        missingMessage="Template not found"
        onBack={isTemplate ? leaveTemplateForm : returnToInventory}
        actionTestID={isTemplate ? undefined : "template-not-found-back"}
      />
    );
  }
  return (
    <ItemFormBody
      key={`${characterId}-${isTemplate}-${template.data.template_id}`}
      characterId={characterId}
      storageId={storageId}
      isTemplate={isTemplate}
      initialTemplate={template.data}
      initialName=""
    />
  );
};

const ItemFormBody = (props: ItemFormBodyProps) => {
  const currencies = useCharacterCurrencies(props.characterId);

  // Coin-derived defaults (value, paid currency) read the live coin set; wait
  // for it rather than seeding the draft with a fallback coin. A failed live
  // query never becomes ready, so it needs its own state.
  if (currencies.error !== undefined) {
    return (
      <QueryScreenState
        status="error"
        errorMessage="Failed to load currency information"
        missingMessage="Failed to load currency information"
        onBack={() => router.back()}
      />
    );
  }
  if (!currencies.isReady) {
    return <ScreenState kind="loading" />;
  }

  return (
    <ItemFormFields
      {...props}
      purse={currencies.purse}
      currencySystem={currencies.system}
    />
  );
};

interface ItemFormFieldsProps extends ItemFormBodyProps {
  purse: CoinPurse;
  currencySystem: CurrencySystem;
}

const ItemFormFields = ({
  characterId,
  storageId,
  isTemplate,
  initialTemplate,
  initialName,
  purse,
  currencySystem,
}: ItemFormFieldsProps) => {
  const db = useDatabase();
  const descriptionRef = useRef<InputRef>(null);
  const [draft, setDraft] = useState(() =>
    createInitialDraft(
      initialTemplate,
      initialName,
      currencySystem,
      isTemplate,
    ),
  );
  const [tagSelection, setTagSelection] = useState<number[] | null>(null);
  // The template the toggle was switched on for ("new" = create one), so a name
  // change that retargets an existing template switches the toggle back off.
  const [saveToLibraryTarget, setSaveToLibraryTarget] = useState<
    number | "new" | null
  >(null);
  const [selectedContainerId, setSelectedContainerId] = useState<number | null>(
    storageId ?? null,
  );
  const [expanded, setExpanded] = useState<ExpandedSection>(null);
  const [acquisition, setAcquisition] = useState<AcquisitionState>({
    kind: "none",
  });
  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const patchDraft = (next: Partial<ItemDraft>) =>
    setDraft((prev) => ({ ...prev, ...next }));
  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready"
      ? characterQuery.data.weight_tracking
      : true;

  const allTags = useCharacterTags(characterId);
  const templates = useItemTemplates();
  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const templateTagIds =
    initialTemplate === null
      ? []
      : resolveTemplateTagIds(initialTemplate.default_tags, allTags);
  const selectedTagIds = tagSelection ?? templateTagIds;
  const visibleSelectedTagIds = selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );
  const toggleTag = (tagId: number) =>
    setTagSelection((prev) => {
      const current = prev ?? templateTagIds;
      return current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId];
    });

  const selectedTagNames = allTags
    .filter((tag) => visibleSelectedTagIds.includes(tag.tag_id))
    .map((tag) => tag.name);
  const matchingTemplate = findItemTemplateByName(templates.data, draft.name);
  const draftValue = parseOptionalNonNegative(draft.valueText);
  const templateStatus = getTemplateMatchStatus(
    matchingTemplate,
    {
      description:
        draft.description.trim().length > 0 ? draft.description.trim() : null,
      weight: parseNonNegative(draft.weightText),
      rarity: draft.rarity,
      value: draftValue,
      value_currency: draftValue === null ? null : draft.valueCurrency,
      tagNames: selectedTagNames,
    },
    { compareWeight: weightTracking, availableTags: allTags },
  );
  const libraryTarget = matchingTemplate?.template_id ?? "new";
  const saveToLibrary =
    templateStatus !== "synced" && saveToLibraryTarget === libraryTarget;

  const containerList = useCharacterContainers(characterId).data;
  const containerId =
    selectedContainerId !== null &&
    containerList.some(
      (container) => container.storage_location_id === selectedContainerId,
    )
      ? selectedContainerId
      : ((
          containerList.find((container) => container.carrying) ??
          containerList[0]
        )?.storage_location_id ?? null);

  const buildAcquisition = (): ItemAcquisition | undefined => {
    if (acquisition.kind === "none") {
      return undefined;
    }
    const note = acquisition.note.trim() || undefined;
    if (acquisition.kind !== "bought") {
      return { kind: acquisition.kind, note };
    }
    const amount = parseNonNegative(acquisition.paidAmountText);
    return {
      kind: "bought",
      amount,
      denomination: acquisition.paidCurrency,
      deductFromPurse:
        acquisition.shouldDeductFromPurse &&
        amountToBase(currencySystem, amount, acquisition.paidCurrency) > 0,
      note,
    };
  };

  const handleDeleteTemplate = () => {
    if (initialTemplate === null) {
      return;
    }
    Keyboard.dismiss();
    void action.run(async () => {
      await deleteItemTemplate(db, initialTemplate.template_id);
      leaveTemplateForm();
    }, "Failed to delete template.");
  };

  const submit = () => {
    const name = draft.name.trim();
    if (name.length === 0 || (!isTemplate && containerId === null)) {
      return;
    }
    Keyboard.dismiss();
    const trimmedDescription = draft.description.trim();
    const description =
      trimmedDescription.length > 0 ? trimmedDescription : null;
    const value = parseOptionalNonNegative(draft.valueText);
    const valueCurrency = value === null ? null : draft.valueCurrency;

    if (isTemplate) {
      void action.run(async () => {
        await saveItemTemplate(
          db,
          {
            name,
            description,
            weight: parseNonNegative(draft.weightText),
            rarity: draft.rarity,
            value,
            value_currency: valueCurrency,
            default_tags: selectedTagNames,
          },
          {
            templateId: initialTemplate?.template_id,
            availableTagNames: allTags.map((tag) => tag.name),
          },
        );
        leaveTemplateForm();
      }, "Failed to save template.");
      return;
    }

    const destinationId = containerId;
    if (destinationId === null) {
      return;
    }
    void action.run(async () => {
      await createItem(
        db,
        {
          name,
          description,
          rarity: draft.rarity,
          character_id: characterId,
          properties: null,
          quantity: parseClampedPositiveInt(draft.quantityText),
          storage_location_id: destinationId,
          weight: weightTracking ? parseNonNegative(draft.weightText) : ZERO,
          value,
          value_currency: valueCurrency,
        },
        visibleSelectedTagIds,
        buildAcquisition(),
        saveToLibrary ? { saveToLibrary: true } : undefined,
      );
      dismissToInventory();
    }, "Failed to save item.");
  };

  const selectChoice = (choice: AcquisitionChoice) =>
    setAcquisition((prev) =>
      selectAcquisitionChoice(
        prev,
        choice,
        {
          text: draft.valueText,
          currency: draft.valueCurrency,
        },
        currencySystem.primaryDenomination,
      ),
    );
  const changeAcquisitionNote = (note: string) =>
    setAcquisition((prev) => (prev.kind === "none" ? prev : { ...prev, note }));
  const patchBoughtAcquisition = (
    patch: Partial<Omit<BoughtAcquisition, "kind">>,
  ) =>
    setAcquisition((prev) =>
      prev.kind === "bought" ? { ...prev, ...patch } : prev,
    );

  const valueSummary =
    draft.valueText.trim().length > 0
      ? `${draft.valueText.trim()} ${draft.valueCurrency}`
      : "Add";
  const acquisitionSummary =
    ACQUISITION_OPTIONS.find((option) => option.id === acquisition.kind)
      ?.label ?? "None";
  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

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
            value={draft.name}
            testID="item-name-input"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => descriptionRef.current?.focus()}
            onChangeText={(name) => patchDraft({ name })}
          />
          <Input
            ref={descriptionRef}
            placeholder="Description"
            value={draft.description}
            testID="item-description-input"
            returnKeyType="done"
            onChangeText={(description) => patchDraft({ description })}
          />
        </View>

        <ItemQuantityWeightRow
          quantityText={draft.quantityText}
          onChangeQuantityText={(quantityText) => patchDraft({ quantityText })}
          weightText={draft.weightText}
          onChangeWeightText={(weightText) => patchDraft({ weightText })}
          showQuantity={!isTemplate}
          showWeight={isTemplate || weightTracking}
        />

        {!isTemplate ? (
          <View style={styles.sectionGroup}>
            <SectionLabel label="Container" />
            <ContainerPicker
              containers={containerList}
              selectedId={containerId}
              onSelect={setSelectedContainerId}
              testIdPrefix="item-container"
              emptyText="No containers"
            />
          </View>
        ) : null}

        <View style={styles.sectionGroup}>
          <SectionLabel label={isTemplate ? "Default tags" : "Tags"} />
          {allTags.length === 0 ? (
            <ThemedText variant="subhead">No tags</ThemedText>
          ) : (
            <TagPicker
              tags={allTags}
              selectedTagIds={selectedTagIds}
              onToggle={toggleTag}
            />
          )}
        </View>

        <View style={styles.sectionGroup}>
          <SectionLabel label="Optional details" />
          <DisclosureCard>
            <DisclosureRow
              label="Value"
              summary={valueSummary}
              highlighted={draft.valueText.trim().length > 0}
              isOpen={expanded === "value"}
              onPress={() => toggle("value")}
              testID="item-value-row"
            />
            {expanded === "value" ? (
              <DisclosureBody gap="none">
                <CoinInput
                  amountText={draft.valueText}
                  onChangeAmountText={(valueText) => patchDraft({ valueText })}
                  currency={draft.valueCurrency}
                  onChangeCurrency={(valueCurrency) =>
                    patchDraft({ valueCurrency })
                  }
                  system={currencySystem}
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </DisclosureBody>
            ) : null}
            {!isTemplate ? (
              <>
                <CardDivider />
                <DisclosureRow
                  label="Acquisition"
                  summary={acquisitionSummary}
                  highlighted={acquisition.kind !== "none"}
                  isOpen={expanded === "acquisition"}
                  onPress={() => toggle("acquisition")}
                  testID="item-acquisition-row"
                />
                {expanded === "acquisition" ? (
                  <ItemAcquisitionSection
                    state={acquisition}
                    purse={purse}
                    system={currencySystem}
                    onSelect={selectChoice}
                    onChangeNote={changeAcquisitionNote}
                    onPatchBought={patchBoughtAcquisition}
                  />
                ) : null}
              </>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={draft.rarity}
              highlighted={draft.rarity !== "Common"}
              isOpen={expanded === "rarity"}
              onPress={() => toggle("rarity")}
              testID="item-rarity-row"
            />
            {expanded === "rarity" ? (
              <DisclosureBody gap="none">
                <RarityPicker
                  value={draft.rarity}
                  onChange={(rarity) => patchDraft({ rarity })}
                  testIdPrefix="item-rarity"
                />
              </DisclosureBody>
            ) : null}
          </DisclosureCard>
        </View>

        {!isTemplate && templates.isReady && templateStatus !== "synced" ? (
          <View style={styles.sectionGroup}>
            <SectionLabel label="Library" />
            <DisclosureCard>
              <SwitchRow
                label={
                  templateStatus === "modified"
                    ? "Update library template"
                    : "Save to library"
                }
                value={saveToLibrary}
                onValueChange={(enabled) =>
                  setSaveToLibraryTarget(enabled ? libraryTarget : null)
                }
                testID="save-to-library-row"
                switchTestID="save-to-library-toggle"
              />
            </DisclosureCard>
          </View>
        ) : null}

        {isTemplate && initialTemplate !== null ? (
          <Button
            title="Delete template"
            variant="destructiveOutline"
            testID="delete-template-button"
            loading={action.submitting}
            disabled={action.submitting}
            onPress={handleDeleteTemplate}
            fullWidth
          />
        ) : null}

        <InlineError message={action.error} />
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title={isTemplate && initialTemplate !== null ? "Save" : "Create"}
          onPress={submit}
          loading={action.submitting}
          disabled={
            action.submitting ||
            draft.name.trim().length === 0 ||
            (!isTemplate && containerId === null)
          }
          testID={isTemplate ? "save-template-button" : "create-item-button"}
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

export default CreateItemForm;
