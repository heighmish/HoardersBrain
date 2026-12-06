import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureBody,
  DisclosureCard,
  DisclosureRow,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import Input from "@/components/Basic/Input";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import { InlineError } from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import RarityPicker from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import ItemContainerSection from "@/components/item-detail/ItemContainerSection";
import ItemRemoveSection from "@/components/item-detail/ItemRemoveSection";
import type {
  DropInput,
  SellInput,
} from "@/components/item-detail/ItemRemoveSection";
import { getRarityToken } from "@/constants/rarity";
import { layout, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  deleteItemRow,
  moveItemToContainer,
  removeItemsFromStack,
  saveItemTemplate,
  splitItemStack,
  transferItemToCharacter,
  updateItemDetails,
  useOneFromItem,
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
import {
  findItemTemplateByName,
  getTemplateMatchStatus,
} from "@/utils/itemTemplates";
import { returnToInventory } from "@/utils/navigation";
import type { PositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, Keyboard, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

// `useOneFromItem` is a repository call, not a hook; the Compiler's hook
// heuristic rejects calling the `use*`-named binding inside a callback.
const consumeOneFromItem = (...args: Parameters<typeof useOneFromItem>) =>
  useOneFromItem(...args);

interface ItemScreenStateProps {
  status: "loading" | "error" | "missing";
  actionTestID?: string;
}

const ItemScreenState = ({ status, actionTestID }: ItemScreenStateProps) => (
  <>
    <AppHeader title="Item" />
    <QueryScreenState
      status={status}
      errorMessage="Failed to load item"
      missingMessage="Item not found"
      onBack={returnToInventory}
      actionTestID={actionTestID}
    />
  </>
);

const ItemDetail = () => {
  const theme = useTheme();
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  const parsedItemId = parseIdParam(itemId);

  return (
    <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      {parsedItemId === null ? (
        <ItemScreenState status="missing" actionTestID="item-not-found-back" />
      ) : (
        <ItemDetailContent itemId={parsedItemId} />
      )}
    </View>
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
    parsedDraftValue,
    normalizedDescription,
    isDirty,
    canUse,
  } = useItemDetailState(
    item,
    initialTagIds,
    allTags,
    currencySystem.primaryDenomination,
  );

  const currentContainer = containers.data.find(
    (container) => container.storage_location_id === item.storage_location_id,
  );

  const showWeight =
    characterQuery.status !== "ready" || characterQuery.data.weight_tracking;

  const matchingTemplate = findItemTemplateByName(templates.data, name);
  const templateStatus = getTemplateMatchStatus(
    matchingTemplate,
    {
      description: normalizedDescription,
      weight: parsedWeight,
      rarity,
      value: parsedDraftValue,
      value_currency: parsedDraftValue === null ? null : valueCurrency,
      tagNames: activeSelectedTags.map((tag) => tag.name),
    },
    { compareWeight: showWeight, availableTags: allTags },
  );

  const canSave = !busy && name.trim().length > 0;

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
  ) => {
    void action.run(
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
  };

  const handleSave = () => {
    if (name.trim().length === 0) {
      return;
    }
    Keyboard.dismiss();
    runAction(
      "save",
      async () => {
        await updateItemDetails(
          db,
          item.item_id,
          {
            name: name.trim(),
            description: normalizedDescription,
            weight: parsedWeight,
            rarity,
            quantity: parsedQuantity,
            value: parsedDraftValue,
            value_currency: parsedDraftValue === null ? null : valueCurrency,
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
    if (name.trim().length === 0) {
      return;
    }
    Keyboard.dismiss();
    runAction(
      "saveTemplate",
      async () => {
        await saveItemTemplate(
          db,
          {
            name: name.trim(),
            description: normalizedDescription,
            weight: parsedWeight,
            rarity,
            value: parsedDraftValue,
            value_currency: parsedDraftValue === null ? null : valueCurrency,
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
    runAction(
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
    runAction(
      "move",
      () => moveItemToContainer(db, item.item_id, destinationId),
      "Failed to move item.",
    );
  };

  const handleSplit = (
    amount: PositiveInt,
    destinationId: number,
    onSuccess: () => void,
  ) =>
    runAction(
      "split",
      async () => {
        await splitItemStack(db, item.item_id, amount, destinationId);
        onSuccess();
      },
      "Failed to split stack.",
    );

  const runRemoval = (
    removal: ItemRemoval,
    fallbackMessage: string,
    onPartialSuccess: () => void,
  ) =>
    runAction(
      "remove",
      async () => {
        const result = await removeItemsFromStack(db, item.item_id, removal);
        if (result.removedAll) {
          return "exit";
        }
        setExpanded(null);
        onPartialSuccess();
      },
      fallbackMessage,
    );

  const handleSell = (input: SellInput, onPartialSuccess: () => void) =>
    runRemoval(
      { kind: "sold", ...input },
      "Failed to sell item.",
      onPartialSuccess,
    );

  const handleDrop = (input: DropInput, onPartialSuccess: () => void) =>
    runRemoval(
      { kind: "dropped", ...input },
      "Failed to drop item.",
      onPartialSuccess,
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
    <View style={styles.flex}>
      <AppHeader
        title="Item"
        rightAction={
          templates.isReady &&
          name.trim().length > 0 &&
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
              disabled={busy || name.trim().length === 0}
              onPress={handleSaveToLibrary}
              testID="item-save-to-library-button"
            />
          ) : undefined
        }
      />
      <KeyboardAwareScrollView
        style={styles.flex}
        bottomOffset={FORM_FOOTER_OFFSET}
        testID="item-detail-screen"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.heroGroup}>
          <Input
            value={name}
            onChangeText={(text) => setName(text)}
            placeholder="Name"
            accessibilityLabel="Item name"
            testID="item-name-input"
            variant="bare"
            style={[theme.type.title, styles.heroName]}
          />
          <Input
            value={description}
            onChangeText={(text) => setDescription(text)}
            placeholder="Add description"
            accessibilityLabel="Description"
            multiline
            textAlignVertical="top"
            testID="item-description-input"
            variant="bare"
            style={[theme.type.body, styles.heroDescription]}
          />
          {rarity !== "Common" ||
          activeSelectedTags.length > 0 ||
          (templates.isReady &&
            templateStatus === "synced" &&
            matchingTemplate !== undefined) ? (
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
                  testID={`item-hero-tag-${tag.name.toLowerCase().replace(/\s+/g, "-")}`}
                />
              ))}
              {templates.isReady &&
              templateStatus === "synced" &&
              matchingTemplate !== undefined ? (
                <BadgeChip
                  label="In library"
                  onPress={() =>
                    router.push({
                      pathname: "/CreateItemForm",
                      params: {
                        mode: "template",
                        templateId: String(matchingTemplate.template_id),
                      },
                    })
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
          onChangeQuantityText={(text) => setQuantityText(text)}
          weightText={weightText}
          onChangeWeightText={(text) => setWeightText(text)}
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

        <View style={styles.sectionGroup}>
          <SectionLabel label="Details" />
          <DisclosureCard>
            <DisclosureRow
              label="Container"
              summary={currentContainer?.name ?? "None"}
              highlighted
              isOpen={expanded === "container"}
              onPress={() => toggleSection("container")}
              testID="item-container-row"
            />
            {expanded === "container" ? (
              <ItemContainerSection
                item={item}
                containers={containers.data}
                busy={busy}
                splitLoading={isLoading("split")}
                onMoveTo={handleMoveTo}
                onSplit={handleSplit}
              />
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Tags"
              summary={
                activeSelectedTags.length > 0
                  ? activeSelectedTags.map((tag) => tag.name).join(", ")
                  : "Add"
              }
              highlighted={activeSelectedTags.length > 0}
              isOpen={expanded === "tags"}
              onPress={() => toggleSection("tags")}
              testID="item-tags-row"
            />
            {expanded === "tags" ? (
              <DisclosureBody>
                <TagPicker
                  tags={allTags}
                  selectedTagIds={visibleSelectedTagIds}
                  onToggle={(tagId) => toggleTag(tagId)}
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Value"
              summary={
                valueText.trim().length > 0
                  ? `${valueText.trim()} ${valueCurrency}`
                  : "Add"
              }
              highlighted={valueText.trim().length > 0}
              isOpen={expanded === "value"}
              onPress={() => toggleSection("value")}
              testID="item-value-row"
            />
            {expanded === "value" ? (
              <DisclosureBody>
                <CoinInput
                  amountText={valueText}
                  onChangeAmountText={(text) => setValueText(text)}
                  currency={valueCurrency}
                  onChangeCurrency={(value) => setValueCurrency(value)}
                  system={currencySystem}
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={rarity}
              highlighted={rarity !== "Common"}
              isOpen={expanded === "rarity"}
              onPress={() => toggleSection("rarity")}
              testID="item-rarity-row"
            />
            {expanded === "rarity" ? (
              <DisclosureBody>
                <RarityPicker
                  value={rarity}
                  onChange={(value) => setRarity(value)}
                  testIdPrefix="item-rarity"
                />
              </DisclosureBody>
            ) : null}
          </DisclosureCard>
        </View>

        <ItemRemoveSection
          item={item}
          draftValue={parsedDraftValue}
          draftValueCurrency={valueCurrency}
          otherCharacters={otherCharacters}
          purse={purse}
          system={currencySystem}
          isOpen={expanded === "remove"}
          onToggleOpen={() => toggleSection("remove")}
          busy={busy}
          removeLoading={isLoading("remove")}
          transferLoading={isLoading("transfer")}
          deleteLoading={isLoading("delete")}
          onSell={handleSell}
          onDrop={handleDrop}
          onTransfer={handleTransfer}
          onDelete={handleDelete}
        />

        <InlineError message={actionError} />
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title="Save"
          onPress={handleSave}
          loading={isLoading("save")}
          disabled={!canSave || !isDirty}
          testID="save-item-button"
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
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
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
  sectionGroup: {
    gap: spacing.xs,
  },
});

export default ItemDetail;
