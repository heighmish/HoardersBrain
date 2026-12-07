import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  Disclosure,
  DisclosureCard,
  Section,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import { Page, PageScroll } from "@/components/Basic/Page";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import { InlineError } from "@/components/Basic/ThemedText";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import { RarityDisclosure } from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import ItemContainerSection from "@/components/item-detail/ItemContainerSection";
import ItemRemoveSection from "@/components/item-detail/ItemRemoveSection";
import { ItemValueDisclosure } from "@/components/item-form/ItemValueDisclosure";
import { getRarityToken } from "@/constants/rarity";
import { layout, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  consumeOneFromItem,
  deleteItemRow,
  moveItemToContainer,
  removeItemsFromStack,
  saveItemTemplate,
  splitItemStack,
  transferItemToCharacter,
  updateItemDetails,
} from "@/db/repositories";
import type { ItemRemoval } from "@/db/repositories";
import { Item } from "@/db/schema";
import { useActiveCharacters } from "@/hooks/useActiveCharacters";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItem } from "@/hooks/useItem";
import {
  ActionKind,
  ExpandedSection,
  useItemDetailState,
} from "@/hooks/useItemDetailState";
import { useItemTagLinks } from "@/hooks/useItemTagLinks";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useTheme } from "@/stores/ThemeContext";
import type { CoinPurse, CurrencySystem } from "@/utils/currency";
import { formatWeight } from "@/utils/encumbrance";
import { parseItemDraft, toTemplateDraft } from "@/utils/itemDraft";
import {
  findItemTemplateByName,
  getTemplateMatchStatus,
} from "@/utils/itemTemplates";
import { openTemplateEditor, returnToInventory } from "@/utils/navigation";
import type { PositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { testIDSlug } from "@/utils/text";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, Keyboard, StyleSheet, View } from "react-native";

interface ItemScreenStateProps {
  status: "loading" | "error" | "missing";
  actionTestID?: string;
}

const ItemScreenState = ({ status, actionTestID }: ItemScreenStateProps) => (
  <Page title="Item">
    <QueryScreenState
      status={status}
      errorMessage="Failed to load item"
      missingMessage="Item not found"
      onBack={returnToInventory}
      actionTestID={actionTestID}
    />
  </Page>
);

const ItemDetail = () => {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  const parsedItemId = parseIdParam(itemId);

  return parsedItemId === null ? (
    <ItemScreenState status="missing" actionTestID="item-not-found-back" />
  ) : (
    <ItemDetailContent itemId={parsedItemId} />
  );
};

const ItemDetailContent = ({ itemId }: { itemId: number }) => {
  const item = useItem(itemId);
  const tagLinks = useItemTagLinks(itemId);

  if (item.status === "error" || tagLinks.error) {
    return <ItemScreenState status="error" />;
  }

  if (item.status !== "ready" || !tagLinks.isReady) {
    return (
      <ItemScreenState
        status={
          item.status === "missing" && tagLinks.isReady ? "missing" : "loading"
        }
        actionTestID="item-not-found-back"
      />
    );
  }

  return (
    <ItemDetailBody
      key={item.data.item_id}
      item={item.data}
      initialTagIds={tagLinks.tagIds}
    />
  );
};

interface ItemDetailBodyProps {
  item: Item;
  initialTagIds: number[];
}

const ItemDetailBody = ({ item, initialTagIds }: ItemDetailBodyProps) => {
  const currencies = useCharacterCurrencies(item.character_id);

  // Currency-aware defaults (value coin, sell coin) need the live coin set;
  // hold the form until it loads so those defaults never start on a guess.
  // A failed live query never becomes ready, so it needs its own state.
  if (currencies.error !== undefined) {
    return <ItemScreenState status="error" />;
  }
  if (!currencies.isReady) {
    return <ItemScreenState status="loading" />;
  }

  return (
    <ItemDetailFields
      item={item}
      initialTagIds={initialTagIds}
      purse={currencies.purse}
      currencySystem={currencies.system}
    />
  );
};

interface ItemDetailFieldsProps extends ItemDetailBodyProps {
  purse: CoinPurse;
  currencySystem: CurrencySystem;
}

const ItemDetailFields = ({
  item,
  initialTagIds,
  purse,
  currencySystem,
}: ItemDetailFieldsProps) => {
  const theme = useTheme();
  const db = useDatabase();

  const [expanded, setExpanded] = useState<ExpandedSection>(null);

  const characterQuery = useCharacter(item.character_id);
  const containers = useCharacterContainers(item.character_id);
  const allTags = useCharacterTags(item.character_id);
  const characters = useActiveCharacters();
  const templates = useItemTemplates();

  const action = useAsyncAction<ActionKind>();

  const busy = action.submitting;
  const actionError = action.error;
  const isLoading = action.isLoading;

  const otherCharacters = characters.data.filter(
    (character) => character.character_id !== item.character_id,
  );

  const {
    name,
    setName,
    description,
    setDescription,
    quantityText,
    setQuantityText,
    weightText,
    setWeightText,
    valueText,
    setValueText,
    valueCurrency,
    setValueCurrency,
    rarity,
    setRarity,
    toggleTag,
    visibleSelectedTagIds,
    activeSelectedTags,
    parsedQuantity,
    parsedWeight,
    isDirty,
    canUse,
  } = useItemDetailState(
    item,
    initialTagIds,
    allTags,
    currencySystem.primaryDenomination,
  );

  const draft = parseItemDraft({
    name,
    description,
    weightText,
    valueText,
    valueCurrency,
    rarity,
  });
  const trimmedName = name.trim();

  const currentContainer = containers.data.find(
    (container) => container.storage_location_id === item.storage_location_id,
  );

  const showWeight =
    characterQuery.status !== "ready" || characterQuery.data.weight_tracking;

  const matchingTemplate = findItemTemplateByName(templates.data, name);
  const templateStatus = getTemplateMatchStatus(
    matchingTemplate,
    toTemplateDraft(
      draft,
      activeSelectedTags.map((tag) => tag.name),
    ),
    { compareWeight: showWeight, availableTags: allTags },
  );
  const inLibraryTemplate =
    templates.isReady && templateStatus === "synced"
      ? matchingTemplate
      : undefined;
  const inLibrary = inLibraryTemplate !== undefined;

  const canSave = !busy && trimmedName.length > 0;

  const toggleSection = (section: Exclude<ExpandedSection, null>) => {
    if (section !== "value") {
      Keyboard.dismiss();
    }
    setExpanded((prev) => (prev === section ? null : section));
  };

  const runAction = (
    kind: ActionKind,
    work: () => Promise<"exit" | void>,
    fallbackMessage: string,
  ) =>
    action.run(
      async () => {
        const outcome = await work();
        if (outcome === "exit") {
          returnToInventory();
          return "exit";
        }
      },
      fallbackMessage,
      kind,
    );

  const handleSave = () => {
    if (trimmedName.length === 0) {
      return;
    }
    Keyboard.dismiss();
    void runAction(
      "save",
      async () => {
        await updateItemDetails(
          db,
          item.item_id,
          {
            ...draft,
            quantity: parsedQuantity,
            properties: item.properties,
          },
          visibleSelectedTagIds,
        );
        return "exit";
      },
      "Failed to save item.",
    );
  };

  const handleSaveToLibrary = () => {
    Keyboard.dismiss();
    void runAction(
      "saveTemplate",
      async () => {
        await saveItemTemplate(
          db,
          {
            name: draft.name,
            description: draft.description,
            weight: draft.weight,
            rarity: draft.rarity,
            value: draft.value,
            value_currency: draft.value_currency,
            default_tags: activeSelectedTags.map((tag) => tag.name),
          },
          {
            upsert: true,
            availableTagNames: allTags.map((tag) => tag.name),
            keepExistingWeight: !showWeight,
          },
        );
        AccessibilityInfo.announceForAccessibility(
          matchingTemplate !== undefined
            ? "Updated library template"
            : "Saved to library",
        );
      },
      "Failed to save template.",
    );
  };

  const handleUseOne = () => {
    const lastOne = item.quantity <= 1;
    void runAction(
      "use",
      async () => {
        await consumeOneFromItem(db, item.item_id);
        return lastOne ? "exit" : undefined;
      },
      "Failed to use item.",
    );
  };

  const handleMoveTo = (destinationId: number) => {
    if (destinationId === item.storage_location_id) {
      return;
    }
    void runAction(
      "move",
      () => moveItemToContainer(db, item.item_id, destinationId),
      "Failed to move item.",
    );
  };

  const handleSplit = (amount: PositiveInt, destinationId: number) =>
    runAction(
      "split",
      () => splitItemStack(db, item.item_id, amount, destinationId),
      "Failed to split stack.",
    );

  const handleRemove = (removal: ItemRemoval): Promise<boolean> =>
    runAction(
      "remove",
      async () => {
        const result = await removeItemsFromStack(db, item.item_id, removal);
        if (result.removedAll) {
          return "exit";
        }
        setExpanded(null);
      },
      removal.kind === "sold" ? "Failed to sell item." : "Failed to drop item.",
    );

  const handleTransfer = (targetId: number) =>
    runAction(
      "transfer",
      async () => {
        await transferItemToCharacter(db, item.item_id, targetId);
        return "exit";
      },
      "Failed to transfer item.",
    );

  const handleDelete = () =>
    runAction(
      "delete",
      async () => {
        await deleteItemRow(db, item.item_id);
        return "exit";
      },
      "Failed to delete item.",
    );

  const rarityToken = getRarityToken(rarity, theme.resolvedMode);

  return (
    <Page
      title="Item"
      rightAction={
        templates.isReady &&
        trimmedName.length > 0 &&
        (templateStatus !== "synced" || isLoading("saveTemplate")) ? (
          <Button
            title={
              templateStatus === "modified"
                ? "Update library"
                : "Save to library"
            }
            variant="secondary"
            size="sm"
            loading={isLoading("saveTemplate")}
            disabled={busy}
            onPress={handleSaveToLibrary}
            testID="item-save-to-library-button"
          />
        ) : undefined
      }
    >
      <PageScroll
        testID="item-detail-screen"
        contentStyle={{ paddingBottom: spacing.lg }}
        footer={
          <Button
            title="Save"
            onPress={handleSave}
            loading={isLoading("save")}
            disabled={!canSave || !isDirty}
            testID="save-item-button"
            fullWidth
          />
        }
      >
        <View style={styles.heroGroup}>
          <Input
            value={name}
            onChangeText={setName}
            placeholder="Name"
            accessibilityLabel="Item name"
            testID="item-name-input"
            variant="bare"
            style={[theme.type.title, styles.heroName]}
          />
          <Input
            value={description}
            onChangeText={setDescription}
            placeholder="Add description"
            accessibilityLabel="Description"
            multiline
            textAlignVertical="top"
            testID="item-description-input"
            variant="bare"
            style={[theme.type.body, styles.heroDescription]}
          />
          {rarity !== "Common" || activeSelectedTags.length > 0 || inLibrary ? (
            <ChipGroup>
              {rarity !== "Common" ? (
                <BadgeChip
                  label={rarity}
                  onPress={() => toggleSection("rarity")}
                  selected
                  color={rarityToken.color}
                  textColor={rarityToken.textColor}
                  testID="item-rarity-badge"
                />
              ) : null}
              {activeSelectedTags.map((tag) => (
                <BadgeChip
                  key={`item-hero-tag-${tag.tag_id}`}
                  label={tag.name}
                  onPress={() => toggleSection("tags")}
                  selected
                  filled={false}
                  color={theme.colors.accent}
                  testID={`item-hero-tag-${testIDSlug(tag.name)}`}
                />
              ))}
              {inLibrary ? (
                <BadgeChip
                  label="In library"
                  onPress={() =>
                    openTemplateEditor(inLibraryTemplate.template_id)
                  }
                  filled={false}
                  color={theme.colors.borderControl}
                  accessibilityLabel="In library, edit template"
                  testID="item-in-library-badge"
                />
              ) : null}
            </ChipGroup>
          ) : null}
        </View>

        <ItemQuantityWeightRow
          quantityText={quantityText}
          onChangeQuantityText={setQuantityText}
          weightText={weightText}
          onChangeWeightText={setWeightText}
          showWeight={showWeight}
          totalWeightLabel={
            parsedQuantity > 1
              ? `${formatWeight(parsedWeight * parsedQuantity)} total`
              : undefined
          }
        />

        {canUse ? (
          <Button
            title="Use 1"
            testID="use-item-button"
            onPress={handleUseOne}
            loading={isLoading("use")}
            disabled={busy}
            fullWidth
          />
        ) : null}

        <Section label="Details">
          <DisclosureCard divided>
            <Disclosure
              label="Container"
              summary={currentContainer?.name ?? "None"}
              highlighted
              isOpen={expanded === "container"}
              onToggle={() => toggleSection("container")}
              testID="item-container-row"
            >
              <ItemContainerSection
                item={item}
                containers={containers.data}
                busy={busy}
                splitLoading={isLoading("split")}
                onMoveTo={handleMoveTo}
                onSplit={handleSplit}
              />
            </Disclosure>
            <Disclosure
              label="Tags"
              summary={
                activeSelectedTags.length > 0
                  ? activeSelectedTags.map((tag) => tag.name).join(", ")
                  : "Add"
              }
              highlighted={activeSelectedTags.length > 0}
              isOpen={expanded === "tags"}
              onToggle={() => toggleSection("tags")}
              testID="item-tags-row"
            >
              <TagPicker
                tags={allTags}
                selectedTagIds={visibleSelectedTagIds}
                onToggle={toggleTag}
              />
            </Disclosure>
            <ItemValueDisclosure
              valueText={valueText}
              valueCurrency={valueCurrency}
              onChangeValueText={setValueText}
              onChangeValueCurrency={setValueCurrency}
              system={currencySystem}
              isOpen={expanded === "value"}
              onToggle={() => toggleSection("value")}
            />
            <RarityDisclosure
              value={rarity}
              onChange={setRarity}
              isOpen={expanded === "rarity"}
              onToggle={() => toggleSection("rarity")}
              rowTestID="item-rarity-row"
              testIdPrefix="item-rarity"
            />
          </DisclosureCard>
        </Section>

        <ItemRemoveSection
          item={item}
          draftValue={draft.value}
          draftValueCurrency={valueCurrency}
          otherCharacters={otherCharacters}
          purse={purse}
          system={currencySystem}
          isOpen={expanded === "remove"}
          onToggleOpen={() => toggleSection("remove")}
          busy={busy}
          isLoading={isLoading}
          onRemove={handleRemove}
          onTransfer={handleTransfer}
          onDelete={handleDelete}
        />

        <InlineError message={actionError} />
      </PageScroll>
    </Page>
  );
};

const styles = StyleSheet.create({
  heroGroup: {
    gap: spacing.xs,
  },
  heroName: {
    minHeight: layout.touchMin,
  },
  heroDescription: {
    minHeight: layout.touchMin,
    paddingVertical: spacing.xs,
  },
});

export default ItemDetail;
