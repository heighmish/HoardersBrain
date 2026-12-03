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
import CoinInput from "@/components/CoinInput";
import {
  ContainerChipPicker,
  resolveSelectedContainerId,
} from "@/components/ContainerChipPicker";
import Input from "@/components/Basic/Input";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import ThemedText from "@/components/Basic/ThemedText";
import { QueryScreenState } from "@/components/Basic/ScreenState";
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
import { useDatabase } from "@/db/DatabaseProvider";
import { createItem, ItemAcquisition } from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItemTemplate } from "@/hooks/useItemTemplate";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  CoinDenomination,
  toCoinPurse,
} from "@/utils/currency";
import {
  findTemplateByName,
  formatValueSummary,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { dismissToInventory, returnToInventory } from "@/utils/navigation";
import {
  parseClampedPositiveInt,
  parseNonNegative,
  parseOptionalNonNegative,
  ZERO,
} from "@/utils/numbers";
import type { NonNegativeNumber } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection = "value" | "acquisition" | "rarity" | null;
type SectionId = Exclude<ExpandedSection, null>;

interface ItemDraft {
  name: string;
  description: string;
  rarity: Rarity;
  weightText: string;
  quantityText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
}

const createInitialDraft = (
  initialTemplate: ItemTemplate | null,
  initialName: string,
): ItemDraft =>
  initialTemplate === null
    ? {
        name: initialName,
        description: "",
        rarity: "Common",
        weightText: "1",
        quantityText: "1",
        valueText: "",
        valueCurrency: "gp",
      }
    : {
        name: initialTemplate.name,
        description: initialTemplate.description ?? "",
        rarity: initialTemplate.rarity,
        weightText: String(initialTemplate.weight),
        quantityText: "1",
        valueText:
          initialTemplate.value === null ? "" : String(initialTemplate.value),
        valueCurrency: initialTemplate.value_currency ?? "gp",
      };

const CreateItemForm = () => {
  const theme = useTheme();
  const character = useSelectedCharacter();
  const { storageId, templateId, initialName } = useLocalSearchParams<{
    storageId?: string;
    templateId?: string;
    initialName?: string;
  }>();
  const parsedStorageId = parseIdParam(storageId) ?? undefined;
  const parsedTemplateId = parseIdParam(templateId);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="New item" />
      {parsedTemplateId !== null ? (
        <TemplatePrefillBody
          key={`${character.id}-${parsedTemplateId}`}
          characterId={character.id}
          storageId={parsedStorageId}
          templateId={parsedTemplateId}
        />
      ) : (
        <ItemFormBody
          key={`${character.id}-custom-${initialName ?? ""}`}
          characterId={character.id}
          storageId={parsedStorageId}
          initialTemplate={null}
          initialName={initialName ?? ""}
        />
      )}
    </View>
  );
};

interface TemplatePrefillBodyProps {
  characterId: number;
  storageId?: number;
  templateId: number;
}

const TemplatePrefillBody = ({
  characterId,
  storageId,
  templateId,
}: TemplatePrefillBodyProps) => {
  const template = useItemTemplate(templateId);

  if (template.status === "ready") {
    return (
      <ItemFormBody
        key={`${characterId}-${template.data.template_id}`}
        characterId={characterId}
        storageId={storageId}
        initialTemplate={template.data}
        initialName=""
      />
    );
  }

  return (
    <QueryScreenState
      status={template.status}
      errorMessage="Failed to load template"
      missingMessage="Template not found"
      onBack={returnToInventory}
      actionTestID="template-not-found-back"
    />
  );
};

const ItemFormBody = ({
  characterId,
  storageId,
  initialTemplate,
  initialName,
}: {
  characterId: number;
  storageId?: number;
  initialTemplate: ItemTemplate | null;
  initialName: string;
}) => {
  const { colors, spacing } = useTheme();
  const db = useDatabase();
  const [draft, setDraft] = useState<ItemDraft>(() =>
    createInitialDraft(initialTemplate, initialName),
  );
  const [tagSelection, setTagSelection] = useState<number[] | null>(null);
  const [saveToLibrary, setSaveToLibrary] = useState(false);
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
  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const templateTagIds =
    initialTemplate === null
      ? []
      : resolveTemplateTagIds(initialTemplate.default_tags, allTags);
  const selectedTagIds = tagSelection ?? templateTagIds;
  const visibleSelectedTagIds = selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );

  const templates = useItemTemplates();
  const matchingTemplate = findTemplateByName(templates.data, draft.name);

  const toggleTag = (tagId: number) => {
    setTagSelection((prev) => {
      const current = prev ?? templateTagIds;
      return current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId];
    });
  };

  const containerList = useCharacterContainers(characterId).data;
  const containerId = resolveSelectedContainerId(
    containerList,
    selectedContainerId,
  );
  const purse =
    characterQuery.status === "ready" ? toCoinPurse(characterQuery.data) : null;

  const buildAcquisition = (): ItemAcquisition | undefined => {
    switch (acquisition.kind) {
      case "none":
        return undefined;
      case "looted":
      case "found": {
        const trimmedNote = acquisition.note.trim();
        return {
          kind: acquisition.kind,
          note: trimmedNote.length > 0 ? trimmedNote : undefined,
        };
      }
      case "bought": {
        const paidAmount = parseNonNegative(acquisition.paidAmountText);
        const paidCopper = amountToCopper(paidAmount, acquisition.paidCurrency);
        const trimmedNote = acquisition.note.trim();
        return {
          kind: "bought",
          amount: paidAmount,
          denomination: acquisition.paidCurrency,
          deductFromPurse: acquisition.shouldDeductFromPurse && paidCopper > 0,
          note: trimmedNote.length > 0 ? trimmedNote : undefined,
        };
      }
    }
  };

  const submit = () => {
    const trimmedName = draft.name.trim();
    if (trimmedName.length === 0 || containerId === null) {
      return;
    }
    Keyboard.dismiss();

    const value = parseOptionalNonNegative(draft.valueText);
    const description = draft.description.trim();
    const acquisitionInput = buildAcquisition();
    const weight = weightTracking ? parseNonNegative(draft.weightText) : ZERO;
    const templateWeight: NonNegativeNumber | undefined = weightTracking
      ? undefined
      : (parseOptionalNonNegative(draft.weightText) ??
        (initialTemplate?.weight as NonNegativeNumber | undefined) ??
        ZERO);

    void action.run(async () => {
      await createItem(
        db,
        {
          name: trimmedName,
          description: description.length > 0 ? description : null,
          rarity: draft.rarity,
          character_id: characterId,
          properties: null,
          quantity: parseClampedPositiveInt(draft.quantityText),
          storage_location_id: containerId,
          weight,
          value,
          value_currency: value === null ? null : draft.valueCurrency,
        },
        visibleSelectedTagIds,
        acquisitionInput,
        saveToLibrary ? { saveToLibrary: true, templateWeight } : undefined,
      );
      dismissToInventory();
    }, "Failed to save item.");
  };

  const selectChoice = (choice: AcquisitionChoice) => {
    setAcquisition((prev) =>
      selectAcquisitionChoice(prev, choice, {
        text: draft.valueText,
        currency: draft.valueCurrency,
      }),
    );
  };

  const changeAcquisitionNote = (note: string) => {
    setAcquisition((prev) => (prev.kind === "none" ? prev : { ...prev, note }));
  };

  const patchBoughtAcquisition = (
    patch: Partial<Omit<BoughtAcquisition, "kind">>,
  ) => {
    setAcquisition((prev) =>
      prev.kind === "bought" ? { ...prev, ...patch } : prev,
    );
  };

  const valueSummary = formatValueSummary(draft.valueText, draft.valueCurrency);
  const acquisitionSummary =
    ACQUISITION_OPTIONS.find((option) => option.id === acquisition.kind)
      ?.label ?? "None";
  const toggle = (section: SectionId) =>
    setExpanded((prev) => (prev === section ? null : section));

  return (
    <View style={{ flex: 1 }}>
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        bottomOffset={FORM_FOOTER_OFFSET}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
      >
        <View style={{ gap: spacing.sm }}>
          <Input
            placeholder="Name"
            value={draft.name}
            testID="item-name-input"
            onChangeText={(name) => patchDraft({ name })}
          />
          <Input
            placeholder="Description"
            value={draft.description}
            testID="item-description-input"
            onChangeText={(description) => patchDraft({ description })}
          />
        </View>

        <ItemQuantityWeightRow
          quantityText={draft.quantityText}
          onChangeQuantityText={(quantityText) => patchDraft({ quantityText })}
          weightText={draft.weightText}
          onChangeWeightText={(weightText) => patchDraft({ weightText })}
          showWeight={weightTracking}
        />

        <View style={{ gap: spacing.xs }}>
          <SectionLabel label="Container" />
          <ContainerChipPicker
            containers={containerList}
            selectedId={containerId}
            onSelect={setSelectedContainerId}
            testIdPrefix="item-container"
          />
        </View>

        <View style={{ gap: spacing.xs }}>
          <SectionLabel label="Tags" />
          <TagPicker
            tags={allTags}
            selectedTagIds={selectedTagIds}
            onToggle={toggleTag}
          />
        </View>

        <View style={{ gap: spacing.xs }}>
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
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </DisclosureBody>
            ) : null}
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
                onSelect={selectChoice}
                onChangeNote={changeAcquisitionNote}
                onPatchBought={patchBoughtAcquisition}
              />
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

        <View style={{ gap: spacing.xs }}>
          <SectionLabel label="Library" />
          <DisclosureCard>
            <SwitchRow
              label="Save to library"
              description={
                matchingTemplate !== undefined
                  ? "Updates existing template"
                  : undefined
              }
              value={saveToLibrary}
              onValueChange={setSaveToLibrary}
              testID="save-to-library-row"
              switchTestID="save-to-library-toggle"
            />
          </DisclosureCard>
        </View>

        {action.error !== null ? (
          <ThemedText variant="caption" style={{ color: colors.error }}>
            {action.error}
          </ThemedText>
        ) : null}
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title="Create"
          onPress={submit}
          loading={action.submitting}
          disabled={
            action.submitting ||
            draft.name.trim().length === 0 ||
            containerId === null
          }
          testID="create-item-button"
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

export default CreateItemForm;
