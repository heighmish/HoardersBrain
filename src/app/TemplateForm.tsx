import Button from "@/components/Basic/Button";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState, { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import { NameDescriptionFields } from "@/components/NameDescriptionFields";
import { RarityDisclosure } from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import { ItemValueDisclosure } from "@/components/item-form/ItemValueDisclosure";
import { useDatabase } from "@/db/DatabaseProvider";
import { deleteItemTemplate, saveItemTemplate } from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import type { CharacterRarities } from "@/hooks/useCharacterRarities";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItemDraft, type ItemDraftText } from "@/hooks/useItemDraft";
import { useItemTemplate } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import type { CurrencySystem } from "@/utils/currency";
import { CURRENCY_LOAD_ERROR } from "@/utils/currencyDefinitions";
import { resolveTemplateTagIds } from "@/utils/itemTemplates";
import { goBackOr } from "@/utils/navigation";
import { parseIdParam } from "@/utils/params";
import { RARITY_LOAD_ERROR, resolveTemplateRarity } from "@/utils/rarity";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard } from "react-native";

type ExpandedSection = "value" | "rarity" | null;

interface TemplateTargetProps {
  characterId: number;
  initialTemplate: ItemTemplate | null;
}

interface TemplateDraftProps extends TemplateTargetProps {
  currencySystem: CurrencySystem;
  rarities: CharacterRarities;
}

const TemplateForm = () => {
  const character = useSelectedCharacter();
  const { templateId: rawTemplateId } = useLocalSearchParams<{
    templateId?: string;
  }>();
  const templateId = parseIdParam(rawTemplateId);
  const title = templateId === null ? "New template" : "Edit template";

  return (
    <Page title={title}>
      {templateId === null ? (
        <CurrencyGate
          key={character.id}
          characterId={character.id}
          initialTemplate={null}
        />
      ) : (
        <TemplateLoader
          key={`${character.id}-${templateId}`}
          characterId={character.id}
          templateId={templateId}
        />
      )}
    </Page>
  );
};

const TemplateLoader = ({
  characterId,
  templateId,
}: {
  characterId: number;
  templateId: number;
}) => {
  const template = useItemTemplate(templateId);
  if (template.status !== "ready") {
    return (
      <QueryScreenState
        status={template.status}
        errorMessage="Failed to load template"
        missingMessage="Template not found"
        onBack={() => goBackOr("/ItemLibrary")}
      />
    );
  }
  return (
    <CurrencyGate
      key={`${characterId}-${template.data.template_id}`}
      characterId={characterId}
      initialTemplate={template.data}
    />
  );
};

// Default value coin reads the live coin set; wait for it rather than seeding
// a draft with a fallback coin. A failed live query never becomes ready, so it
// needs its own state.
const CurrencyGate = ({ characterId, initialTemplate }: TemplateTargetProps) => {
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
    <TemplateDraft
      characterId={characterId}
      initialTemplate={initialTemplate}
      currencySystem={currencies.system}
      rarities={rarities}
    />
  );
};

const TemplateDraft = ({
  characterId,
  initialTemplate,
  currencySystem,
  rarities,
}: TemplateDraftProps) => {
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
    useItemDraft<string | null>({
      initialDraft: {
        name: initialTemplate?.name ?? "",
        description: initialTemplate?.description ?? "",
        rarity: initialTemplate?.rarity ?? null,
        weightText: String(initialTemplate?.weight ?? 1),
        valueText:
          initialTemplate?.value == null || templateCurrency === null
            ? ""
            : String(initialTemplate.value),
        valueCurrency: templateCurrency ?? currencySystem.primaryDenomination,
      } satisfies ItemDraftText<string | null>,
      allTags,
      defaultTagIds,
    });

  const matchedRarity = resolveTemplateRarity(draft.rarity, rarities.byLowerName);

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
  const showRarity = rarities.rarities.length > 0 || draft.rarity !== null;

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
          {showRarity ? (
            <RarityDisclosure
              rarities={rarities.rarities}
              selectedRarityId={matchedRarity?.rarity_id ?? null}
              unmatchedRarityName={
                matchedRarity === null ? draft.rarity : null
              }
              onChange={(rarity) => patch({ rarity: rarity?.name ?? null })}
              isOpen={expanded === "rarity"}
              onToggle={() => toggle("rarity")}
              rowTestID="item-rarity-row"
              testIdPrefix="item-rarity"
            />
          ) : null}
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

export default TemplateForm;
