import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  DisclosureRow,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import PursePreview from "@/components/PursePreview";
import RarityPicker from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import { Rarity } from "@/constants/databaseTypes";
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
import { Item } from "@/db/schema";
import { useActiveCharacters } from "@/hooks/useActiveCharacters";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItem } from "@/hooks/useItem";
import { useItemTagLinks } from "@/hooks/useItemTagLinks";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  CoinDenomination,
  CoinPurse,
  formatCoinAmount,
  formatCopperInDenomination,
  formatPurseSummary,
  toCoinPurse,
} from "@/utils/currency";
import { formatWeight } from "@/utils/encumbrance";
import { returnToInventory } from "@/utils/navigation";
import {
  formatDecimal,
  parseClampedPositiveInt,
  parseNonNegative,
  parseOptionalNonNegative,
  parsePositiveInt,
  stepIntText,
  toNonNegative,
} from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useReducer, useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection =
  "container" | "tags" | "value" | "rarity" | "remove" | null;

type MoveMode = "all" | "split";

type RemoveKind = "sell" | "drop" | "transfer" | "delete";

type ActionKind =
  "save" | "move" | "split" | "use" | "remove" | "transfer" | "delete";

interface DetailState {
  name: string;
  description: string;
  quantityText: string;
  weightText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
  rarity: Rarity;
  selectedTagIds: number[];
  syncedItemQty: number;
  expanded: ExpandedSection;
  moveMode: MoveMode;
  splitAmountText: string;
  splitDestinationId: number | null;
  removeKind: RemoveKind;
  sellQtyText: string;
  sellAmountText: string;
  sellCurrency: CoinDenomination;
  addToPurse: boolean;
  sellNote: string;
  dropQtyText: string;
  dropNote: string;
  transferTargetId: number | null;
}

type DetailAction =
  | { type: "PATCH"; patch: Partial<DetailState> }
  | { type: "TOGGLE_TAG"; tagId: number }
  | { type: "SYNC_LIVE_QUANTITY"; quantity: number }
  | { type: "TOGGLE_EXPANDED"; value: Exclude<ExpandedSection, null> }
  | {
      type: "SET_SELL_QTY_TEXT";
      value: string;
      unitValue: number | null;
      maxQuantity: number;
    };

const createInitialState = ({
  item,
  initialTagIds,
}: {
  item: Item;
  initialTagIds: number[];
}): DetailState => ({
  name: item.name,
  description: item.description ?? "",
  quantityText: String(item.quantity),
  weightText: String(item.weight),
  valueText: item.value === null ? "" : String(item.value),
  valueCurrency: item.value_currency ?? "gp",
  rarity: item.rarity,
  selectedTagIds: [...initialTagIds],
  syncedItemQty: item.quantity,
  expanded: null,
  moveMode: "all",
  splitAmountText: "1",
  splitDestinationId: null,
  removeKind: "sell",
  sellQtyText: "1",
  sellAmountText: "",
  sellCurrency: item.value_currency ?? "gp",
  addToPurse: true,
  sellNote: "",
  dropQtyText: "1",
  dropNote: "",
  transferTargetId: null,
});

const detailReducer = (
  state: DetailState,
  action: DetailAction,
): DetailState => {
  switch (action.type) {
    case "PATCH":
      return { ...state, ...action.patch };
    case "TOGGLE_TAG":
      return {
        ...state,
        selectedTagIds: state.selectedTagIds.includes(action.tagId)
          ? state.selectedTagIds.filter((id) => id !== action.tagId)
          : [...state.selectedTagIds, action.tagId],
      };
    case "SYNC_LIVE_QUANTITY": {
      if (state.syncedItemQty === action.quantity) {
        return state;
      }
      const maxQty = action.quantity > 1 ? action.quantity : 1;
      const maxSplit = action.quantity > 1 ? action.quantity - 1 : 1;
      const prevMaxSplit =
        state.syncedItemQty > 1 ? state.syncedItemQty - 1 : 1;
      // Only follow live quantity updates while the field still shows the
      // value it was last synced to, so unsaved typing is never overwritten.
      return {
        ...state,
        syncedItemQty: action.quantity,
        quantityText:
          state.quantityText === String(state.syncedItemQty)
            ? String(action.quantity)
            : state.quantityText,
        sellQtyText:
          parseClampedPositiveInt(state.sellQtyText, state.syncedItemQty) >
          maxQty
            ? String(maxQty)
            : state.sellQtyText,
        dropQtyText:
          parseClampedPositiveInt(state.dropQtyText, state.syncedItemQty) >
          maxQty
            ? String(maxQty)
            : state.dropQtyText,
        splitAmountText:
          parseClampedPositiveInt(state.splitAmountText, prevMaxSplit) >
          maxSplit
            ? String(maxSplit)
            : state.splitAmountText,
      };
    }
    case "TOGGLE_EXPANDED":
      return {
        ...state,
        expanded: state.expanded === action.value ? null : action.value,
      };
    case "SET_SELL_QTY_TEXT": {
      const unitValue =
        action.unitValue !== null && action.unitValue > 0
          ? action.unitValue
          : null;
      const previousQty = parseClampedPositiveInt(
        state.sellQtyText,
        action.maxQuantity,
      );
      const nextQty = parseClampedPositiveInt(action.value, action.maxQuantity);
      const trimmedAmount = state.sellAmountText.trim();
      let nextAmount = state.sellAmountText;
      if (unitValue !== null) {
        // Keep quick-picked (100% or 50%) prices in step with quantity without
        // overwriting a custom price the user typed themselves.
        for (const ratio of [1, 0.5] as const) {
          if (
            trimmedAmount === formatDecimal(unitValue * previousQty * ratio)
          ) {
            nextAmount = formatDecimal(unitValue * nextQty * ratio);
            break;
          }
        }
      }
      return {
        ...state,
        sellQtyText: action.value,
        sellAmountText: nextAmount,
      };
    }
    default:
      return state;
  }
};

interface StackQuantityPickerProps {
  value: string;
  maxQuantity: number;
  selectedQty: number;
  onChange: (text: string) => void;
  testIdPrefix: "sell" | "drop";
}

const StackQuantityPicker = ({
  value,
  maxQuantity,
  selectedQty,
  onChange,
  testIdPrefix,
}: StackQuantityPickerProps) => {
  const theme = useTheme();
  const chipColor = (selected: boolean) =>
    selected ? theme.colors.accent : theme.colors.border;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <NumericInput
        keyboardType="number-pad"
        value={value}
        testID={`${testIdPrefix}-quantity-input`}
        onChangeText={onChange}
        buttonDecrement={() =>
          onChange(stepIntText(value, -1, { min: 1, max: maxQuantity }))
        }
        buttonIncrement={() =>
          onChange(stepIntText(value, 1, { min: 1, max: maxQuantity }))
        }
      />
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: theme.spacing.xs,
        }}
      >
        <BadgeChip
          label="1"
          onPress={() => onChange("1")}
          selected={selectedQty === 1}
          color={chipColor(selectedQty === 1)}
          testID={`${testIdPrefix}-qty-one`}
        />
        <BadgeChip
          label={`All (${maxQuantity})`}
          onPress={() => onChange(String(maxQuantity))}
          selected={selectedQty === maxQuantity}
          color={chipColor(selectedQty === maxQuantity)}
          testID={`${testIdPrefix}-qty-all`}
        />
      </View>
    </View>
  );
};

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

  const [draft, dispatch] = useReducer(
    detailReducer,
    { item, initialTagIds },
    createInitialState,
  );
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

  const patch = (next: Partial<DetailState>) =>
    dispatch({ type: "PATCH", patch: next });

  useEffect(() => {
    dispatch({ type: "SYNC_LIVE_QUANTITY", quantity: item.quantity });
  }, [item.quantity]);

  const containerList = containers.data;
  const currentContainer = containerList.find(
    (container) => container.storage_location_id === item.storage_location_id,
  );
  const otherContainers = containerList.filter(
    (container) => container.storage_location_id !== item.storage_location_id,
  );

  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const visibleSelectedTagIds = draft.selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );
  const activeSelectedTags = allTags.filter((tag) =>
    visibleSelectedTagIds.includes(tag.tag_id),
  );

  const otherCharacters = characters.data.filter(
    (character) => character.character_id !== item.character_id,
  );

  const purse: CoinPurse | null =
    characterQuery.status === "ready" ? toCoinPurse(characterQuery.data) : null;

  const showWeight =
    characterQuery.status !== "ready" || characterQuery.data.weight_tracking;

  const parsedQuantity = parseClampedPositiveInt(draft.quantityText);
  const parsedWeight = parseNonNegative(draft.weightText);
  const parsedDraftValue = parseOptionalNonNegative(draft.valueText);

  const normalizedDescription =
    draft.description.trim().length === 0 ? null : draft.description.trim();
  const normalizedItemDescription =
    item.description !== null && item.description.trim().length > 0
      ? item.description.trim()
      : null;
  const initialVisibleTagIds = initialTagIds
    .filter((id) => activeTagIds.has(id))
    .sort((a, b) => a - b);
  const sortedSelectedTagIds = [...visibleSelectedTagIds].sort((a, b) => a - b);
  const tagsDirty =
    initialVisibleTagIds.length !== sortedSelectedTagIds.length ||
    initialVisibleTagIds.some(
      (id, index) => id !== sortedSelectedTagIds[index],
    );

  const isDirty =
    draft.name.trim() !== item.name ||
    normalizedDescription !== normalizedItemDescription ||
    parsedQuantity !== item.quantity ||
    parsedWeight !== item.weight ||
    parsedDraftValue !== item.value ||
    (parsedDraftValue !== null &&
      draft.valueCurrency !== (item.value_currency ?? "gp")) ||
    draft.rarity !== item.rarity ||
    tagsDirty;

  const canSave = !busy && draft.name.trim().length > 0;

  const hasOtherCharacters = otherCharacters.length > 0;
  const removeKind: RemoveKind =
    draft.removeKind === "transfer" && !hasOtherCharacters
      ? "sell"
      : draft.removeKind;

  const sellQty = parseClampedPositiveInt(draft.sellQtyText, item.quantity);
  const parsedSellAmount = parseNonNegative(draft.sellAmountText);
  const sellCopper = amountToCopper(parsedSellAmount, draft.sellCurrency);
  const sellTarget = item.quantity > 1 ? String(sellQty) : "item";
  const sellButtonTitle =
    sellCopper > 0
      ? `Sell ${sellTarget} for ${formatCopperInDenomination(sellCopper, draft.sellCurrency)}`
      : `Sell ${sellTarget}`;

  const quickAmounts =
    parsedDraftValue !== null && parsedDraftValue > 0
      ? [
          {
            label: `50% (${formatCoinAmount(toNonNegative(parsedDraftValue * sellQty * 0.5), draft.valueCurrency)})`,
            amount: formatDecimal(parsedDraftValue * sellQty * 0.5),
            currency: draft.valueCurrency,
          },
          {
            label: `100% (${formatCoinAmount(toNonNegative(parsedDraftValue * sellQty), draft.valueCurrency)})`,
            amount: formatDecimal(parsedDraftValue * sellQty),
            currency: draft.valueCurrency,
          },
        ]
      : [];

  const dropQty = parseClampedPositiveInt(draft.dropQtyText, item.quantity);
  const dropButtonTitle = item.quantity > 1 ? `Drop ${dropQty}` : "Drop item";

  const parsedSplitAmount = parsePositiveInt(draft.splitAmountText);
  const splitAmountValid =
    parsedSplitAmount !== null && parsedSplitAmount <= item.quantity - 1;
  const splitMode =
    draft.moveMode === "split" &&
    item.quantity > 1 &&
    otherContainers.length > 0;
  const validSplitDestinationId = otherContainers.some(
    (container) => container.storage_location_id === draft.splitDestinationId,
  )
    ? draft.splitDestinationId
    : null;

  const soleOtherCharacter =
    otherCharacters.length === 1 ? otherCharacters[0] : undefined;
  const effectiveTransferTargetId =
    draft.transferTargetId ?? soleOtherCharacter?.character_id ?? null;
  const selectedTransferTarget =
    otherCharacters.find(
      (character) => character.character_id === effectiveTransferTargetId,
    ) ?? null;
  const validTransferTargetId = selectedTransferTarget?.character_id ?? null;

  const canUse = activeSelectedTags.some((tag) => tag.is_usable);

  const prefillSellPrice = () => {
    if (
      draft.sellAmountText.trim().length === 0 &&
      parsedDraftValue !== null &&
      parsedDraftValue > 0
    ) {
      patch({
        sellAmountText: formatDecimal(parsedDraftValue * sellQty),
        sellCurrency: draft.valueCurrency,
      });
    }
  };

  const toggleSection = (section: Exclude<ExpandedSection, null>) => {
    if (section !== "value") {
      Keyboard.dismiss();
    }
    dispatch({ type: "TOGGLE_EXPANDED", value: section });
  };

  const handleToggleRemoveSection = () => {
    Keyboard.dismiss();
    if (draft.expanded === "remove") {
      patch({ expanded: null });
      return;
    }
    patch({ expanded: "remove" });
    if (removeKind === "sell") {
      prefillSellPrice();
    }
  };

  const handleSelectRemoveKind = (kind: RemoveKind) => {
    Keyboard.dismiss();
    patch({ removeKind: kind });
    if (kind === "sell") {
      prefillSellPrice();
    }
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
        await useOneFromItem(db, item.item_id);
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
      async () => {
        await moveItemToContainer(db, item.item_id, destinationId);
        if (draft.splitDestinationId === destinationId) {
          patch({ splitDestinationId: null });
        }
      },
      "Failed to move item.",
    );
  };

  const handleSplit = () => {
    if (
      !splitAmountValid ||
      parsedSplitAmount === null ||
      validSplitDestinationId === null
    ) {
      return;
    }
    const destinationId = validSplitDestinationId;
    const amount = parsedSplitAmount;
    runExclusive(
      "split",
      async () => {
        await splitItemStack(db, item.item_id, amount, destinationId);
        patch({
          splitAmountText: "1",
          splitDestinationId: null,
          moveMode: "all",
        });
      },
      "Failed to split stack.",
    );
  };

  const handleSell = () => {
    Keyboard.dismiss();
    const note = draft.sellNote.trim();
    runExclusive(
      "remove",
      async () => {
        const result = await removeItemsFromStack(db, item.item_id, {
          kind: "sold",
          quantity: sellQty,
          amount: parsedSellAmount,
          denomination: draft.sellCurrency,
          addToPurse: draft.addToPurse,
          note: note.length > 0 ? note : undefined,
        });
        if (result.removedAll) {
          return true;
        }
        patch({
          expanded: null,
          sellQtyText: "1",
          sellAmountText: "",
          sellNote: "",
        });
      },
      "Failed to sell item.",
    );
  };

  const handleDrop = () => {
    Keyboard.dismiss();
    const note = draft.dropNote.trim();
    runExclusive(
      "remove",
      async () => {
        const result = await removeItemsFromStack(db, item.item_id, {
          kind: "dropped",
          quantity: dropQty,
          note: note.length > 0 ? note : undefined,
        });
        if (result.removedAll) {
          return true;
        }
        patch({ expanded: null, dropQtyText: "1", dropNote: "" });
      },
      "Failed to drop item.",
    );
  };

  const handleTransfer = () => {
    if (validTransferTargetId === null) {
      return;
    }
    Keyboard.dismiss();
    const targetId = validTransferTargetId;
    runExclusive(
      "transfer",
      async () => {
        await transferItemToCharacter(db, item.item_id, targetId);
        return true;
      },
      "Failed to transfer item.",
    );
  };

  const handleDelete = () => {
    Keyboard.dismiss();
    runExclusive(
      "delete",
      async () => {
        await deleteItemRow(db, item.item_id);
        return true;
      },
      "Failed to delete item.",
    );
  };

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

  const expandedBody = {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  } as const;

  const setSellQtyText = (value: string) => {
    dispatch({
      type: "SET_SELL_QTY_TEXT",
      value,
      unitValue: parsedDraftValue,
      maxQuantity: item.quantity,
    });
  };

  const adjustSplitAmount = (delta: number) => {
    patch({
      splitAmountText: stepIntText(draft.splitAmountText, delta, {
        min: 1,
        max: item.quantity - 1,
      }),
    });
  };

  const unitChipColor = (selected: boolean) =>
    selected ? theme.colors.accent : theme.colors.border;

  const removeSummary =
    draft.expanded === "remove"
      ? `${removeKind.charAt(0).toUpperCase()}${removeKind.slice(1)}`
      : "Sell, drop…";

  const removeKindOptions: readonly { kind: RemoveKind; label: string }[] = [
    { kind: "sell", label: "Sell" },
    { kind: "drop", label: "Drop" },
    ...(hasOtherCharacters
      ? [{ kind: "transfer" as const, label: "Transfer" }]
      : []),
    { kind: "delete", label: "Delete" },
  ];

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
              <View style={expandedBody}>
                {item.quantity > 1 && otherContainers.length > 0 ? (
                  <View style={chipRow}>
                    <BadgeChip
                      label={`Move all (${item.quantity})`}
                      onPress={() => patch({ moveMode: "all" })}
                      selected={draft.moveMode === "all"}
                      color={unitChipColor(draft.moveMode === "all")}
                      testID="move-mode-all"
                    />
                    <BadgeChip
                      label="Split stack"
                      onPress={() => patch({ moveMode: "split" })}
                      selected={draft.moveMode === "split"}
                      color={unitChipColor(draft.moveMode === "split")}
                      testID="move-mode-split"
                    />
                  </View>
                ) : null}
                {splitMode ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    <NumericInput
                      keyboardType="number-pad"
                      value={draft.splitAmountText}
                      testID="split-amount-input"
                      onChangeText={(text) => patch({ splitAmountText: text })}
                      buttonDecrement={() => adjustSplitAmount(-1)}
                      buttonIncrement={() => adjustSplitAmount(1)}
                    />
                    <ThemedText variant="caption">
                      {`Choose 1 to ${item.quantity - 1}`}
                    </ThemedText>
                    <View style={chipRow}>
                      {otherContainers.map((container) => {
                        const selected =
                          draft.splitDestinationId ===
                          container.storage_location_id;
                        return (
                          <BadgeChip
                            key={`split-destination-${container.storage_location_id}`}
                            label={container.name}
                            onPress={() =>
                              patch({
                                splitDestinationId:
                                  container.storage_location_id,
                              })
                            }
                            selected={selected}
                            color={unitChipColor(selected)}
                            testID={`split-destination-${container.storage_location_id}`}
                          />
                        );
                      })}
                    </View>
                    <Button
                      title="Split"
                      size="sm"
                      testID="confirm-split-button"
                      onPress={handleSplit}
                      loading={isLoading("split")}
                      disabled={
                        busy ||
                        !splitAmountValid ||
                        validSplitDestinationId === null
                      }
                      fullWidth
                    />
                  </View>
                ) : (
                  <View style={chipRow}>
                    {containerList.map((container) => {
                      const selected =
                        container.storage_location_id ===
                        item.storage_location_id;
                      return (
                        <BadgeChip
                          key={`item-container-${container.storage_location_id}`}
                          label={container.name}
                          onPress={() =>
                            handleMoveTo(container.storage_location_id)
                          }
                          selected={selected}
                          color={unitChipColor(selected)}
                          testID={`item-container-${container.storage_location_id}`}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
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
              <View style={expandedBody}>
                <TagPicker
                  tags={allTags}
                  selectedTagIds={visibleSelectedTagIds}
                  onToggle={(tagId) => dispatch({ type: "TOGGLE_TAG", tagId })}
                />
              </View>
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
              <View style={expandedBody}>
                <CoinInput
                  amountText={draft.valueText}
                  onChangeAmountText={(text) => patch({ valueText: text })}
                  currency={draft.valueCurrency}
                  onChangeCurrency={(value) => patch({ valueCurrency: value })}
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </View>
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
              <View style={expandedBody}>
                <RarityPicker
                  value={draft.rarity}
                  onChange={(rarity) => patch({ rarity })}
                  testIdPrefix="item-rarity"
                />
              </View>
            ) : null}
          </DisclosureCard>
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Actions" />
          <DisclosureCard>
            <DisclosureRow
              label="Remove item"
              summary={removeSummary}
              highlighted={draft.expanded === "remove"}
              isOpen={draft.expanded === "remove"}
              onPress={handleToggleRemoveSection}
              testID="item-remove-row"
            />
            {draft.expanded === "remove" ? (
              <View style={expandedBody}>
                <View style={chipRow}>
                  {removeKindOptions.map(({ kind, label }) => {
                    const selected = removeKind === kind;
                    const isDelete = kind === "delete";
                    return (
                      <BadgeChip
                        key={kind}
                        label={label}
                        onPress={() => handleSelectRemoveKind(kind)}
                        selected={selected}
                        color={
                          isDelete
                            ? theme.colors.error
                            : unitChipColor(selected)
                        }
                        filled={isDelete ? selected : undefined}
                        testID={`item-remove-${kind}`}
                      />
                    );
                  })}
                </View>

                {removeKind === "sell" ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    {item.quantity > 1 ? (
                      <StackQuantityPicker
                        value={draft.sellQtyText}
                        maxQuantity={item.quantity}
                        selectedQty={sellQty}
                        onChange={setSellQtyText}
                        testIdPrefix="sell"
                      />
                    ) : null}
                    <CoinInput
                      amountText={draft.sellAmountText}
                      onChangeAmountText={(value) =>
                        patch({ sellAmountText: value })
                      }
                      currency={draft.sellCurrency}
                      onChangeCurrency={(value) =>
                        patch({ sellCurrency: value })
                      }
                      placeholder="Sale price"
                      testIdPrefix="sell"
                    />
                    {quickAmounts.length > 0 ? (
                      <View style={chipRow}>
                        {quickAmounts.map((option) => {
                          const selected =
                            draft.sellAmountText.trim() === option.amount &&
                            draft.sellCurrency === option.currency;
                          return (
                            <BadgeChip
                              key={`sell-quick-${option.label}`}
                              label={option.label}
                              onPress={() =>
                                patch({
                                  sellAmountText: option.amount,
                                  sellCurrency: option.currency,
                                })
                              }
                              selected={selected}
                              color={unitChipColor(selected)}
                            />
                          );
                        })}
                      </View>
                    ) : null}
                    {purse !== null ? (
                      <ThemedText
                        variant="caption"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        Purse: {formatPurseSummary(purse)}
                      </ThemedText>
                    ) : null}
                    {sellCopper > 0 ? (
                      <SwitchRow
                        label="Add to purse"
                        description="Turn off if coins go to party loot"
                        value={draft.addToPurse}
                        onValueChange={(value) => patch({ addToPurse: value })}
                        paddingHorizontal={0}
                        paddingVertical={0}
                        switchAccessible={false}
                        testID="sell-add-purse-toggle"
                      />
                    ) : null}
                    {draft.addToPurse && purse !== null ? (
                      <PursePreview
                        purse={purse}
                        direction="receive"
                        amountText={draft.sellAmountText}
                        currency={draft.sellCurrency}
                        label="After sale"
                      />
                    ) : null}
                    <Input
                      placeholder="Buyer / note (optional)"
                      value={draft.sellNote}
                      onChangeText={(text) => patch({ sellNote: text })}
                      testID="sell-note-input"
                    />
                    <Button
                      title={sellButtonTitle}
                      testID="confirm-sell-button"
                      onPress={handleSell}
                      loading={isLoading("remove")}
                      disabled={busy}
                      fullWidth
                    />
                  </View>
                ) : null}

                {removeKind === "drop" ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    {item.quantity > 1 ? (
                      <StackQuantityPicker
                        value={draft.dropQtyText}
                        maxQuantity={item.quantity}
                        selectedQty={dropQty}
                        onChange={(text) => patch({ dropQtyText: text })}
                        testIdPrefix="drop"
                      />
                    ) : null}
                    <Input
                      placeholder="Note (optional)"
                      value={draft.dropNote}
                      onChangeText={(text) => patch({ dropNote: text })}
                      testID="drop-note-input"
                    />
                    <Button
                      title={dropButtonTitle}
                      testID="confirm-drop-button"
                      onPress={handleDrop}
                      loading={isLoading("remove")}
                      disabled={busy}
                      fullWidth
                    />
                  </View>
                ) : null}

                {removeKind === "transfer" && hasOtherCharacters ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    <View style={chipRow}>
                      {otherCharacters.map((character) => {
                        const selected =
                          character.character_id === effectiveTransferTargetId;
                        return (
                          <BadgeChip
                            key={`transfer-target-${character.character_id}`}
                            label={character.name}
                            onPress={() =>
                              patch({
                                transferTargetId: character.character_id,
                              })
                            }
                            selected={selected}
                            color={unitChipColor(selected)}
                            testID={`transfer-target-${character.character_id}`}
                          />
                        );
                      })}
                    </View>
                    <Button
                      title={
                        selectedTransferTarget !== null
                          ? `Transfer to ${selectedTransferTarget.name}`
                          : "Transfer"
                      }
                      testID="confirm-transfer-button"
                      onPress={handleTransfer}
                      loading={isLoading("transfer")}
                      disabled={busy || validTransferTargetId === null}
                      fullWidth
                    />
                  </View>
                ) : null}

                {removeKind === "delete" ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    <ThemedText variant="caption">
                      Removes this item without changing your purse.
                    </ThemedText>
                    <Button
                      title="Delete item"
                      testID="delete-item-button"
                      variant="secondary"
                      onPress={handleDelete}
                      loading={isLoading("delete")}
                      disabled={busy}
                      fullWidth
                      style={{ borderColor: theme.colors.error }}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </DisclosureCard>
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
