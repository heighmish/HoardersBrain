import Button from "@/components/Basic/Button";
import {
  Disclosure,
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState, { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import AttributeFields from "@/components/AttributeFields";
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
import { useCharacterAttributes } from "@/hooks/useCharacterAttributes";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItemDraft, type ItemDraftText } from "@/hooks/useItemDraft";
import { useItemTemplate, useItemTemplates } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import {
  acquisitionSummary,
  initialAcquisitionState,
  toItemAcquisition,
  type AcquisitionState,
} from "@/utils/acquisition";
import {
  AttributeValue,
  buildItemPropertiesPayload,
} from "@/utils/attributes";
import { resolveContainerId } from "@/utils/containers";
import type {
  CoinDenomination,
  CoinPurse,
  CurrencySystem,
} from "@/utils/currency";
import { CURRENCY_LOAD_ERROR } from "@/utils/currencyDefinitions";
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

type ExpandedSection = "value" | "acquisition" | "rarity" | "attributes" | null;

interface FormTargetProps {
  characterId: number;
  storageId?: number;
  isTemplate: boolean;
  initialTemplate: ItemTemplate | null;
  initialName: string;
}

interface DraftBodyProps {
  characterId: number;
  initialTemplate: ItemTemplate | null;
  initialName: string;
  currencySystem: CurrencySystem;
}

interface CreateItemBodyProps extends DraftBodyProps {
  storageId?: number;
  purse: CoinPurse;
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
        <CurrencyGate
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
    <CurrencyGate
      key={`${characterId}-${isTemplate}-${template.data.template_id}`}
      characterId={characterId}
      storageId={storageId}
      isTemplate={isTemplate}
      initialTemplate={template.data}
      initialName=""
    />
  );
};

// Coin-derived defaults (value, paid currency) read the live coin set; wait for
// it rather than seeding a draft with a fallback coin. A failed live query
// never becomes ready, so it needs its own state.
const CurrencyGate = ({
  characterId,
  storageId,
  isTemplate,
  initialTemplate,
  initialName,
}: FormTargetProps) => {
  const currencies = useCharacterCurrencies(characterId);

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

  return isTemplate ? (
    <TemplateFormBody
      characterId={characterId}
      initialTemplate={initialTemplate}
      initialName={initialName}
      currencySystem={currencies.system}
    />
  ) : (
    <CreateItemBody
      characterId={characterId}
      storageId={storageId}
      initialTemplate={initialTemplate}
      initialName={initialName}
      purse={currencies.purse}
      currencySystem={currencies.system}
    />
  );
};

const CreateItemBody = ({
  characterId,
  storageId,
  initialTemplate,
  initialName,
  purse,
  currencySystem,
}: CreateItemBodyProps) => {
  const db = useDatabase();
  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready"
      ? characterQuery.data.weight_tracking
      : true;

  const allTags = useCharacterTags(characterId);
  const allAttributes = useCharacterAttributes(characterId);
  const templates = useItemTemplates();
  const defaultTagIds =
    initialTemplate === null
      ? []
      : resolveTemplateTagIds(initialTemplate.default_tags, allTags);
  const activeCurrency = findActiveCurrency(initialTemplate, currencySystem);

  const { draft, patch, parsed, selectedTagIds, selectedTags, toggleTag } =
    useItemDraft({
      initialDraft: {
        name: initialTemplate?.name ?? initialName,
        description: initialTemplate?.description ?? "",
        rarity: initialTemplate?.rarity ?? "Common",
        weightText: String(initialTemplate?.weight ?? 1),
        valueText:
          initialTemplate?.value == null || activeCurrency === null
            ? ""
            : String(initialTemplate.value),
        valueCurrency: activeCurrency ?? currencySystem.primaryDenomination,
      } satisfies ItemDraftText,
      allTags,
      defaultTagIds,
    });

  const [quantityText, setQuantityText] = useState("1");
  // The template the toggle was switched on for ("new" = create one), so a name
  // change that retargets an existing template switches the toggle back off.
  const [saveToLibraryTarget, setSaveToLibraryTarget] = useState<
    number | "new" | null
  >(null);
  const [selectedContainerId, setSelectedContainerId] = useState<number | null>(
    storageId ?? null,
  );
  const [expanded, setExpanded] = useState<ExpandedSection>(null);
  const [attributeValues, setAttributeValues] = useState<
    Record<number, AttributeValue | null>
  >({});
  const [acquisition, setAcquisition] = useState<AcquisitionState>(
    initialAcquisitionState,
  );
  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const matchingTemplate = findItemTemplateByName(templates.data, draft.name);
  const templateStatus = getTemplateMatchStatus(
    matchingTemplate,
    { ...parsed, tagNames: selectedTags.map((tag) => tag.name) },
    { compareWeight: weightTracking, availableTags: allTags },
  );
  const libraryTarget = matchingTemplate?.template_id ?? "new";
  const saveToLibrary =
    templateStatus !== "synced" && saveToLibraryTarget === libraryTarget;

  const containerList = useCharacterContainers(characterId).data;
  const containerId = resolveContainerId(containerList, selectedContainerId);

  const submit = () => {
    if (parsed.name.length === 0) {
      return;
    }
    Keyboard.dismiss();
    if (containerId === null) {
      return;
    }
    void action.run(async () => {
      await createItem(
        db,
        {
          name: parsed.name,
          description: parsed.description,
          rarity: parsed.rarity,
          character_id: characterId,
          properties: buildItemPropertiesPayload(
            attributeValues,
            allAttributes,
          ),
          quantity: parseClampedPositiveInt(quantityText),
          storage_location_id: containerId,
          weight: weightTracking ? parsed.weight : ZERO,
          value: parsed.value,
          value_currency: parsed.value_currency,
        },
        selectedTagIds,
        toItemAcquisition(acquisition, currencySystem),
        saveToLibrary ? { saveToLibrary: true } : undefined,
      );
      dismissToInventory();
    }, "Failed to save item.");
  };

  const handleAttributeChange = (
    attributeId: number,
    value: AttributeValue | null,
  ) =>
    setAttributeValues((prev) =>
      prev[attributeId] === value ? prev : { ...prev, [attributeId]: value },
    );

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

  return (
    <PageScroll
      footer={
        <Button
          title="Create"
          onPress={submit}
          loading={action.submitting}
          disabled={
            action.submitting ||
            parsed.name.length === 0 ||
            containerId === null
          }
          testID="create-item-button"
          fullWidth
        />
      }
    >
      <NameDescriptionFields
        testIdPrefix="item"
        name={draft.name}
        description={draft.description}
        onChangeName={(name) => patch({ name })}
        onChangeDescription={(description) => patch({ description })}
      />

      <ItemQuantityWeightRow
        quantityText={quantityText}
        onChangeQuantityText={setQuantityText}
        weightText={draft.weightText}
        onChangeWeightText={(weightText) => patch({ weightText })}
        showWeight={weightTracking}
      />

      <Section label="Container">
        <ContainerPicker
          containers={containerList}
          selectedId={containerId}
          onSelect={setSelectedContainerId}
          testIdPrefix="item-container"
          emptyText="No containers"
        />
      </Section>

      <Section label="Tags">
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
            onChangeValueText={(valueText) => patch({ valueText })}
            onChangeValueCurrency={(valueCurrency) => patch({ valueCurrency })}
            system={currencySystem}
            isOpen={expanded === "value"}
            onToggle={() => toggle("value")}
          />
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
          <RarityDisclosure
            value={draft.rarity}
            onChange={(rarity) => patch({ rarity })}
            isOpen={expanded === "rarity"}
            onToggle={() => toggle("rarity")}
            rowTestID="item-rarity-row"
            testIdPrefix="item-rarity"
          />
          <AttributeFields
            definitions={allAttributes}
            values={attributeValues}
            onChange={handleAttributeChange}
            isOpen={expanded === "attributes"}
            onToggle={() => toggle("attributes")}
          />
        </DisclosureCard>
      </Section>

      {templates.isReady && templateStatus !== "synced" ? (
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

      <InlineError message={action.error} />
    </PageScroll>
  );
};

const TemplateFormBody = ({
  characterId,
  initialTemplate,
  initialName,
  currencySystem,
}: DraftBodyProps) => {
  const db = useDatabase();
  const allTags = useCharacterTags(characterId);
  const defaultTagIds =
    initialTemplate === null
      ? []
      : resolveTemplateTagIds(initialTemplate.default_tags, allTags);
  // Templates are shared by every character, so editing one keeps its own
  // price and coin even when the active character has no such coin.
  const templateCurrency = initialTemplate?.value_currency ?? null;

  const { draft, patch, parsed, selectedTagIds, selectedTags, toggleTag } =
    useItemDraft({
      initialDraft: {
        name: initialTemplate?.name ?? initialName,
        description: initialTemplate?.description ?? "",
        rarity: initialTemplate?.rarity ?? "Common",
        weightText: String(initialTemplate?.weight ?? 1),
        valueText:
          initialTemplate?.value == null || templateCurrency === null
            ? ""
            : String(initialTemplate.value),
        valueCurrency: templateCurrency ?? currencySystem.primaryDenomination,
      } satisfies ItemDraftText,
      allTags,
      defaultTagIds,
    });

  const [expanded, setExpanded] = useState<ExpandedSection>(null);
  const action = useAsyncAction({ keepBusyOnSuccess: true });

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
    if (parsed.name.length === 0) {
      return;
    }
    Keyboard.dismiss();
    void action.run(async () => {
      await saveItemTemplate(
        db,
        {
          name: parsed.name,
          description: parsed.description,
          weight: parsed.weight,
          rarity: parsed.rarity,
          value: parsed.value,
          value_currency: parsed.value_currency,
          default_tags: selectedTags.map((tag) => tag.name),
        },
        {
          templateId: initialTemplate?.template_id,
          availableTagNames: allTags.map((tag) => tag.name),
        },
      );
      goBackOr("/ItemLibrary");
    }, "Failed to save template.");
  };

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

  return (
    <PageScroll
      footer={
        <Button
          title={initialTemplate !== null ? "Save" : "Create"}
          onPress={submit}
          loading={action.submitting}
          disabled={action.submitting || parsed.name.length === 0}
          testID="save-template-button"
          fullWidth
        />
      }
    >
      <NameDescriptionFields
        testIdPrefix="item"
        name={draft.name}
        description={draft.description}
        onChangeName={(name) => patch({ name })}
        onChangeDescription={(description) => patch({ description })}
      />

      <ItemQuantityWeightRow
        quantityText="1"
        onChangeQuantityText={() => undefined}
        weightText={draft.weightText}
        onChangeWeightText={(weightText) => patch({ weightText })}
        showQuantity={false}
        showWeight
      />

      <Section label="Default tags">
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
            onChangeValueText={(valueText) => patch({ valueText })}
            onChangeValueCurrency={(valueCurrency) => patch({ valueCurrency })}
            system={currencySystem}
            isOpen={expanded === "value"}
            onToggle={() => toggle("value")}
          />
          <RarityDisclosure
            value={draft.rarity}
            onChange={(rarity) => patch({ rarity })}
            isOpen={expanded === "rarity"}
            onToggle={() => toggle("rarity")}
            rowTestID="item-rarity-row"
            testIdPrefix="item-rarity"
          />
        </DisclosureCard>
      </Section>

      {initialTemplate !== null ? (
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
