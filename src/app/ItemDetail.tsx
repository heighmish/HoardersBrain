import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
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
import ThemedText from "@/components/Basic/ThemedText";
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
import { rarityColors } from "@/constants/rarity";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  deleteItemRow,
  moveItemToContainer,
  removeItemsFromStack,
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
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItem } from "@/hooks/useItem";
import {
  ActionKind,
  ExpandedSection,
  useItemDetailState,
} from "@/hooks/useItemDetailState";
import { useItemTagLinks } from "@/hooks/useItemTagLinks";
import { useTheme } from "@/stores/ThemeContext";
import { CoinPurse, toCoinPurse } from "@/utils/currency";
import { formatWeight } from "@/utils/encumbrance";
import { returnToInventory } from "@/utils/navigation";
import type { PositiveInt } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Keyboard, View } from "react-native";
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
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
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
  const theme = useTheme();
  const db = useDatabase();

  const [leaving, setLeaving] = useState(false);
  const [activeAction, setActiveAction] = useState<ActionKind | null>(null);
  const actionLockRef = useRef(false);

  const characterQuery = useCharacter(item.character_id);
  const containers = useCharacterContainers(item.character_id);
  const allTags = useCharacterTags(item.character_id);
  const characters = useActiveCharacters();

  const action = useAsyncAction();

  const busy = leaving || action.submitting;
  const actionError = action.error;

  const otherCharacters = characters.data.filter(
    (character) => character.character_id !== item.character_id,
  );

  const {
    draft,
    dispatch,
    patch,
    visibleSelectedTagIds,
    activeSelectedTags,
    parsedQuantity,
    parsedWeight,
    parsedDraftValue,
    normalizedDescription,
    isDirty,
    canUse,
  } = useItemDetailState(item, initialTagIds, allTags);

  const currentContainer = containers.data.find(
    (container) => container.storage_location_id === item.storage_location_id,
  );

  const purse: CoinPurse | null =
    characterQuery.status === "ready" ? toCoinPurse(characterQuery.data) : null;

  const showWeight =
    characterQuery.status !== "ready" || characterQuery.data.weight_tracking;

  const canSave = !busy && draft.name.trim().length > 0;

  const toggleSection = (section: Exclude<ExpandedSection, null>) => {
    if (section !== "value") {
      Keyboard.dismiss();
    }
    dispatch({ type: "TOGGLE_EXPANDED", value: section });
  };

  const runExclusive = (
    kind: ActionKind,
    work: () => Promise<boolean | void>,
    fallbackMessage: string,
  ) => {
    if (busy || actionLockRef.current) {
      return;
    }
    actionLockRef.current = true;
    setActiveAction(kind);
    let shouldStayLocked = false;
    void action
      .run(async () => {
        const exited = await work();
        if (exited === true) {
          shouldStayLocked = true;
          setLeaving(true);
          returnToInventory();
        }
      }, fallbackMessage)
      .finally(() => {
        if (!shouldStayLocked) {
          actionLockRef.current = false;
          setActiveAction(null);
        }
      });
  };

  const isLoading = (kind: ActionKind) =>
    (action.submitting || leaving) && activeAction === kind;

  const handleSave = () => {
    if (draft.name.trim().length === 0) {
      return;
    }
    Keyboard.dismiss();
    runExclusive(
      "save",
      async () => {
        await updateItemDetails(
          db,
          item.item_id,
          {
            name: draft.name.trim(),
            description: normalizedDescription,
            weight: parsedWeight,
            rarity: draft.rarity,
            quantity: parsedQuantity,
            value: parsedDraftValue,
            value_currency:
              parsedDraftValue === null ? null : draft.valueCurrency,
            properties: item.properties,
          },
          visibleSelectedTagIds,
        );
        return true;
      },
      "Failed to save item.",
    );
  };

  const handleUseOne = () => {
    const lastOne = item.quantity <= 1;
    runExclusive(
      "use",
      async () => {
        await consumeOneFromItem(db, item.item_id);
        return lastOne;
      },
      "Failed to use item.",
    );
  };

  const handleMoveTo = (destinationId: number) => {
    if (destinationId === item.storage_location_id) {
      return;
    }
    runExclusive(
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
    runExclusive(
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
    runExclusive(
      "remove",
      async () => {
        const result = await removeItemsFromStack(db, item.item_id, removal);
        if (result.removedAll) {
          return true;
        }
        patch({ expanded: null });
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
    runExclusive(
      "transfer",
      async () => {
        await transferItemToCharacter(db, item.item_id, targetId);
        return true;
      },
      "Failed to transfer item.",
    );

  const handleDelete = () =>
    runExclusive(
      "delete",
      async () => {
        await deleteItemRow(db, item.item_id);
        return true;
      },
      "Failed to delete item.",
    );

  const heroInputStyle = {
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 0,
  } as const;

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  return (
    <View style={{ flex: 1 }}>
      <AppHeader title="Item" />
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        bottomOffset={FORM_FOOTER_OFFSET}
        testID="item-detail-screen"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          paddingBottom: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <View style={{ gap: theme.spacing.xs }}>
          <Input
            value={draft.name}
            onChangeText={(text) => patch({ name: text })}
            placeholder="Name"
            accessibilityLabel="Item name"
            testID="item-name-input"
            style={[theme.type.title, heroInputStyle]}
          />
          <Input
            value={draft.description}
            onChangeText={(text) => patch({ description: text })}
            placeholder="Add description"
            accessibilityLabel="Description"
            multiline
            textAlignVertical="top"
            testID="item-description-input"
            style={[
              theme.type.body,
              heroInputStyle,
              {
                minHeight: theme.layout.touchMin,
                paddingVertical: theme.spacing.xs,
              },
            ]}
          />
          {draft.rarity !== "Common" || activeSelectedTags.length > 0 ? (
            <View style={chipRow}>
              {draft.rarity !== "Common" ? (
                <BadgeChip
                  label={draft.rarity}
                  onPress={() => toggleSection("rarity")}
                  selected
                  color={rarityColors[draft.rarity]}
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
            </View>
          ) : null}
        </View>

        <ItemQuantityWeightRow
          quantityText={draft.quantityText}
          onChangeQuantityText={(text) => patch({ quantityText: text })}
          weightText={draft.weightText}
          onChangeWeightText={(text) => patch({ weightText: text })}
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

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Details" />
          <DisclosureCard>
            <DisclosureRow
              label="Container"
              summary={currentContainer?.name ?? "None"}
              highlighted
              isOpen={draft.expanded === "container"}
              onPress={() => toggleSection("container")}
              testID="item-container-row"
            />
            {draft.expanded === "container" ? (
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
              isOpen={draft.expanded === "tags"}
              onPress={() => toggleSection("tags")}
              testID="item-tags-row"
            />
            {draft.expanded === "tags" ? (
              <DisclosureBody>
                <TagPicker
                  tags={allTags}
                  selectedTagIds={visibleSelectedTagIds}
                  onToggle={(tagId) => dispatch({ type: "TOGGLE_TAG", tagId })}
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Value"
              summary={
                draft.valueText.trim().length > 0
                  ? `${draft.valueText.trim()} ${draft.valueCurrency}`
                  : "Add"
              }
              highlighted={draft.valueText.trim().length > 0}
              isOpen={draft.expanded === "value"}
              onPress={() => toggleSection("value")}
              testID="item-value-row"
            />
            {draft.expanded === "value" ? (
              <DisclosureBody>
                <CoinInput
                  amountText={draft.valueText}
                  onChangeAmountText={(text) => patch({ valueText: text })}
                  currency={draft.valueCurrency}
                  onChangeCurrency={(value) => patch({ valueCurrency: value })}
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={draft.rarity}
              highlighted={draft.rarity !== "Common"}
              isOpen={draft.expanded === "rarity"}
              onPress={() => toggleSection("rarity")}
              testID="item-rarity-row"
            />
            {draft.expanded === "rarity" ? (
              <DisclosureBody>
                <RarityPicker
                  value={draft.rarity}
                  onChange={(rarity) => patch({ rarity })}
                  testIdPrefix="item-rarity"
                />
              </DisclosureBody>
            ) : null}
          </DisclosureCard>
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Actions" />
          <ItemRemoveSection
            item={item}
            draftValue={parsedDraftValue}
            draftValueCurrency={draft.valueCurrency}
            otherCharacters={otherCharacters}
            purse={purse}
            isOpen={draft.expanded === "remove"}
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
        </View>

        {actionError !== null ? (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {actionError}
          </ThemedText>
        ) : null}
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

export default ItemDetail;
