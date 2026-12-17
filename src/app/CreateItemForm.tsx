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
import ContainerPicker from "@/components/ContainerPicker";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import { NameDescriptionFields } from "@/components/NameDescriptionFields";
import { RarityDisclosure } from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import ItemAcquisitionSection from "@/components/item-form/ItemAcquisitionSection";
import { ItemValueDisclosure } from "@/components/item-form/ItemValueDisclosure";
import { useDatabase } from "@/db/DatabaseProvider";
import { createItem } from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import type { CharacterRarities } from "@/hooks/useCharacterRarities";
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
  returnToInventory,
} from "@/utils/navigation";
import { parseClampedPositiveInt, ZERO } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { RARITY_LOAD_ERROR, resolveTemplateRarity } from "@/utils/rarity";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";

type ExpandedSection = "value" | "acquisition" | "rarity" | null;

interface CurrencyGateProps {
  characterId: number;
  storageId?: number;
  initialTemplate: ItemTemplate | null;
  initialName: string;
}

interface CreateItemBodyProps extends CurrencyGateProps {
  purse: CoinPurse;
  currencySystem: CurrencySystem;
  rarities: CharacterRarities;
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
  } = useLocalSearchParams<{
    storageId?: string;
    templateId?: string;
    initialName?: string;
  }>();
  const templateId = parseIdParam(rawTemplateId);
  const storageId = parseIdParam(rawStorageId) ?? undefined;

  return (
    <Page title="New item">
      {templateId === null ? (
        <CurrencyGate
          key={`${character.id}-${initialName}`}
          characterId={character.id}
          storageId={storageId}
          initialTemplate={null}
          initialName={initialName}
        />
      ) : (
        <TemplateLoader
          key={`${character.id}-${templateId}`}
          characterId={character.id}
          storageId={storageId}
          templateId={templateId}
        />
      )}
    </Page>
  );
};

const TemplateLoader = ({
  characterId,
  storageId,
  templateId,
}: {
  characterId: number;
  storageId?: number;
  templateId: number;
}) => {
  const template = useItemTemplate(templateId);
  if (template.status !== "ready") {
    return (
      <QueryScreenState
        status={template.status}
        errorMessage="Failed to load template"
        missingMessage="Template not found"
        onBack={returnToInventory}
        actionTestID="template-not-found-back"
      />
    );
  }
  return (
    <CurrencyGate
      key={`${characterId}-${template.data.template_id}`}
      characterId={characterId}
      storageId={storageId}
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
  initialTemplate,
  initialName,
}: CurrencyGateProps) => {
  const currencies = useCharacterCurrencies(characterId);
  const rarities = useCharacterRarities(characterId);
  const loadError =
    currencies.error !== undefined
      ? CURRENCY_LOAD_ERROR
      : rarities.error !== undefined
        ? RARITY_LOAD_ERROR
        : null;

  if (loadError !== null) {
    return (
      <QueryScreenState
        status="error"
        errorMessage={loadError}
        missingMessage={loadError}
        onBack={() => router.back()}
      />
    );
  }
  if (!currencies.isReady || !rarities.isReady) {
    return <ScreenState kind="loading" />;
  }

  return (
    <CreateItemBody
      characterId={characterId}
      storageId={storageId}
      initialTemplate={initialTemplate}
      initialName={initialName}
      purse={currencies.purse}
      currencySystem={currencies.system}
      rarities={rarities}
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
  rarities,
}: CreateItemBodyProps) => {
  const db = useDatabase();
  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready"
      ? characterQuery.data.weight_tracking
      : true;

  const allTags = useCharacterTags(characterId);
  const templates = useItemTemplates();
  const defaultTagIds =
    initialTemplate === null
      ? []
      : resolveTemplateTagIds(initialTemplate.default_tags, allTags);
  const activeCurrency = findActiveCurrency(initialTemplate, currencySystem);
  const initialRarityId =
    resolveTemplateRarity(initialTemplate?.rarity ?? null, rarities.byLowerName)
      ?.rarity_id ?? null;

  const { draft, patch, parsed, selectedTagIds, selectedTags, toggleTag } =
    useItemDraft({
      initialDraft: {
        name: initialTemplate?.name ?? initialName,
        description: initialTemplate?.description ?? "",
        rarity: initialRarityId,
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

  const selectedRarity =
    draft.rarity === null
      ? null
      : (rarities.byId.get(draft.rarity) ?? null);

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
  const [acquisition, setAcquisition] = useState<AcquisitionState>(
    initialAcquisitionState,
  );
  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const matchingTemplate = findItemTemplateByName(templates.data, draft.name);
  const templateStatus = getTemplateMatchStatus(
    matchingTemplate,
    {
      ...parsed,
      rarity: selectedRarity?.name ?? null,
      tagNames: selectedTags.map((tag) => tag.name),
    },
    {
      compareWeight: weightTracking,
      availableTags: allTags,
      availableRarityNames: rarities.rarities.map((rarity) => rarity.name),
    },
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
          rarity_id: parsed.rarity,
          character_id: characterId,
          properties: null,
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

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));
  const showRarity = rarities.rarities.length > 0 || draft.rarity !== null;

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
          {showRarity ? (
            <RarityDisclosure
              rarities={rarities.rarities}
              selectedRarityId={draft.rarity}
              onChange={(rarity) =>
                patch({ rarity: rarity?.rarity_id ?? null })
              }
              isOpen={expanded === "rarity"}
              onToggle={() => toggle("rarity")}
              rowTestID="item-rarity-row"
              testIdPrefix="item-rarity"
            />
          ) : null}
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

export default CreateItemForm;
