import Button from "@/components/Basic/Button";
import {
  Disclosure,
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import ScreenState, { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { Page, PageScroll } from "@/components/Basic/Page";
import ContainerPicker from "@/components/ContainerPicker";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import { NameDescriptionFields } from "@/components/NameDescriptionFields";
import { RarityDisclosure } from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import ItemAcquisitionSection from "@/components/item-form/ItemAcquisitionSection";
import { ItemValueDisclosure } from "@/components/item-form/ItemValueDisclosure";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  createItem,
  deleteItemTemplate,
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
import {
  acquisitionSummary,
  initialAcquisitionState,
  toItemAcquisition,
  type AcquisitionState,
} from "@/utils/acquisition";
import { resolveContainerId } from "@/utils/containers";
import { CoinDenomination, CoinPurse, CurrencySystem } from "@/utils/currency";
import { CURRENCY_LOAD_ERROR } from "@/utils/currencyDefinitions";
import {
  parseItemDraft,
  selectVisibleTags,
  toTemplateDraft,
  toggleId,
  type ItemDraftText,
} from "@/utils/itemDraft";
import {
  findItemTemplateByName,
  getTemplateMatchStatus,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import {
  dismissToInventory,
  goBackOr,
  returnToInventory,
} from "@/utils/navigation";
import { parseClampedPositiveInt, ZERO } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";

type ExpandedSection = "value" | "acquisition" | "rarity" | null;

interface ItemDraft extends ItemDraftText {
  quantityText: string;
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

const CreateItemForm = () => {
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
    <Page title={title}>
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
    </Page>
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
        onBack={isTemplate ? () => goBackOr("/ItemLibrary") : returnToInventory}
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
        errorMessage={CURRENCY_LOAD_ERROR}
        missingMessage={CURRENCY_LOAD_ERROR}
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
  const [acquisition, setAcquisition] = useState<AcquisitionState>(
    initialAcquisitionState,
  );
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
  const templateTagIds =
    initialTemplate === null
      ? []
      : resolveTemplateTagIds(initialTemplate.default_tags, allTags);
  const selectedTagIds = tagSelection ?? templateTagIds;
  const visibleSelection = selectVisibleTags(allTags, selectedTagIds);
  const toggleTag = (tagId: number) => {
    setTagSelection((prev) => toggleId(prev ?? templateTagIds, tagId));
  };

  const selectedTagNames = visibleSelection.tags.map((tag) => tag.name);
  const parsedDraft = parseItemDraft(draft);
  const matchingTemplate = findItemTemplateByName(templates.data, draft.name);
  const templateStatus = getTemplateMatchStatus(
    matchingTemplate,
    toTemplateDraft(parsedDraft, selectedTagNames),
    { compareWeight: weightTracking, availableTags: allTags },
  );
  const libraryTarget = matchingTemplate?.template_id ?? "new";
  const saveToLibrary =
    templateStatus !== "synced" && saveToLibraryTarget === libraryTarget;

  const containerList = useCharacterContainers(characterId).data;
  const containerId = resolveContainerId(containerList, selectedContainerId);

  const handleDeleteTemplate = () => {
    if (initialTemplate === null) {
      return;
    }
    Keyboard.dismiss();
    void action.run(async () => {
      await deleteItemTemplate(db, initialTemplate.template_id);
      goBackOr("/ItemLibrary");
    }, "Failed to delete template.");
  };

  const submit = () => {
    const { name, description, weight, rarity, value, value_currency } =
      parsedDraft;
    if (name.length === 0) {
      return;
    }
    Keyboard.dismiss();

    if (isTemplate) {
      void action.run(async () => {
        await saveItemTemplate(
          db,
          {
            name,
            description,
            weight,
            rarity,
            value,
            value_currency,
            default_tags: selectedTagNames,
          },
          {
            templateId: initialTemplate?.template_id,
            availableTagNames: allTags.map((tag) => tag.name),
          },
        );
        goBackOr("/ItemLibrary");
      }, "Failed to save template.");
      return;
    }

    if (containerId === null) {
      return;
    }
    void action.run(async () => {
      await createItem(
        db,
        {
          name,
          description,
          rarity,
          character_id: characterId,
          properties: null,
          quantity: parseClampedPositiveInt(draft.quantityText),
          storage_location_id: containerId,
          weight: weightTracking ? weight : ZERO,
          value,
          value_currency,
        },
        visibleSelection.ids,
        toItemAcquisition(acquisition, currencySystem),
        saveToLibrary ? { saveToLibrary: true } : undefined,
      );
      dismissToInventory();
    }, "Failed to save item.");
  };

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

  return (
    <PageScroll
      footer={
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
      }
    >
      <NameDescriptionFields
        testIdPrefix="item"
        name={draft.name}
        description={draft.description}
        onChangeName={(name) => patchDraft({ name })}
        onChangeDescription={(description) => patchDraft({ description })}
      />

      <ItemQuantityWeightRow
        quantityText={draft.quantityText}
        onChangeQuantityText={(quantityText) => patchDraft({ quantityText })}
        weightText={draft.weightText}
        onChangeWeightText={(weightText) => patchDraft({ weightText })}
        showQuantity={!isTemplate}
        showWeight={isTemplate || weightTracking}
      />

      {!isTemplate ? (
        <Section label="Container">
          <ContainerPicker
            containers={containerList}
            selectedId={containerId}
            onSelect={setSelectedContainerId}
            testIdPrefix="item-container"
            emptyText="No containers"
          />
        </Section>
      ) : null}

      <Section label={isTemplate ? "Default tags" : "Tags"}>
        {allTags.length === 0 ? (
          <ThemedText variant="subhead">No tags</ThemedText>
        ) : (
          <TagPicker
            tags={allTags}
            selectedTagIds={selectedTagIds}
            onToggle={toggleTag}
          />
        )}
      </Section>

      <Section label="Optional details">
        <DisclosureCard divided>
          <ItemValueDisclosure
            valueText={draft.valueText}
            valueCurrency={draft.valueCurrency}
            onChangeValueText={(valueText) => patchDraft({ valueText })}
            onChangeValueCurrency={(valueCurrency) =>
              patchDraft({ valueCurrency })
            }
            system={currencySystem}
            isOpen={expanded === "value"}
            onToggle={() => toggle("value")}
          />
          {!isTemplate ? (
            <Disclosure
              label="Acquisition"
              summary={acquisitionSummary(acquisition)}
              highlighted={acquisition.kind !== "none"}
              isOpen={expanded === "acquisition"}
              onToggle={() => toggle("acquisition")}
              testID="item-acquisition-row"
            >
              <ItemAcquisitionSection
                state={acquisition}
                onChange={setAcquisition}
                itemValue={{
                  text: draft.valueText,
                  currency: draft.valueCurrency,
                }}
                purse={purse}
                system={currencySystem}
              />
            </Disclosure>
          ) : null}
          <RarityDisclosure
            value={draft.rarity}
            onChange={(rarity) => patchDraft({ rarity })}
            isOpen={expanded === "rarity"}
            onToggle={() => toggle("rarity")}
            rowTestID="item-rarity-row"
            testIdPrefix="item-rarity"
          />
        </DisclosureCard>
      </Section>

      {!isTemplate && templates.isReady && templateStatus !== "synced" ? (
        <Section label="Library">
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
            />
          </DisclosureCard>
        </Section>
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
    </PageScroll>
  );
};

export default CreateItemForm;
