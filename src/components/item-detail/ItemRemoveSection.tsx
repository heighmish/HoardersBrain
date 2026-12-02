import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  DisclosureBody,
  DisclosureCard,
  DisclosureRow,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import PursePreview from "@/components/PursePreview";
import type { Character, Item } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import {
  CoinDenomination,
  CoinPurse,
  amountToCopper,
  formatCoinAmount,
  formatCopperInDenomination,
  formatPurseSummary,
} from "@/utils/currency";
import type { NonNegativeNumber, PositiveInt } from "@/utils/numbers";
import {
  formatDecimal,
  parseClampedPositiveInt,
  parseNonNegative,
  stepIntText,
  toNonNegative,
} from "@/utils/numbers";
import { useEffect, useReducer } from "react";
import { Keyboard, View } from "react-native";

type RemoveKind = "sell" | "drop" | "transfer" | "delete";

export interface SellInput {
  quantity: PositiveInt;
  amount: NonNegativeNumber;
  denomination: CoinDenomination;
  addToPurse: boolean;
  note?: string;
}

export interface DropInput {
  quantity: PositiveInt;
  note?: string;
}

interface RemoveState {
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

type RemoveAction =
  | { type: "PATCH"; patch: Partial<RemoveState> }
  | { type: "SELECT_KIND"; kind: RemoveKind }
  | {
      type: "SET_SELL_QTY_TEXT";
      value: string;
      unitValue: number | null;
      maxQuantity: number;
    }
  | { type: "RESET_SELL" }
  | { type: "RESET_DROP" }
  | { type: "SYNC_QUANTITY"; quantity: number };

const createInitialRemoveState = (item: Item): RemoveState => ({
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

const clampToMax = (text: string, max: number) =>
  Number.parseInt(text, 10) > max ? String(max) : text;

const removeReducer = (
  state: RemoveState,
  action: RemoveAction,
): RemoveState => {
  switch (action.type) {
    case "PATCH":
      return { ...state, ...action.patch };
    case "SELECT_KIND":
      return { ...state, removeKind: action.kind };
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
    case "RESET_SELL":
      return { ...state, sellQtyText: "1", sellAmountText: "", sellNote: "" };
    case "RESET_DROP":
      return { ...state, dropQtyText: "1", dropNote: "" };
    case "SYNC_QUANTITY": {
      // Keep the fields in range when the live stack shrinks under them.
      const maxQty = action.quantity > 1 ? action.quantity : 1;
      const sellQtyText = clampToMax(state.sellQtyText, maxQty);
      const dropQtyText = clampToMax(state.dropQtyText, maxQty);
      if (
        sellQtyText === state.sellQtyText &&
        dropQtyText === state.dropQtyText
      ) {
        return state;
      }
      return { ...state, sellQtyText, dropQtyText };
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
          testID={`${testIdPrefix}-qty-one`}
        />
        <BadgeChip
          label={`All (${maxQuantity})`}
          onPress={() => onChange(String(maxQuantity))}
          selected={selectedQty === maxQuantity}
          testID={`${testIdPrefix}-qty-all`}
        />
      </View>
    </View>
  );
};

interface ItemRemoveSectionProps {
  item: Item;
  draftValue: number | null;
  draftValueCurrency: CoinDenomination;
  otherCharacters: Character[];
  purse: CoinPurse | null;
  isOpen: boolean;
  onToggleOpen: () => void;
  busy: boolean;
  removeLoading: boolean;
  transferLoading: boolean;
  deleteLoading: boolean;
  onSell: (input: SellInput, onPartialSuccess: () => void) => void;
  onDrop: (input: DropInput, onPartialSuccess: () => void) => void;
  onTransfer: (targetCharacterId: number) => void;
  onDelete: () => void;
}

/** Remove-item disclosure: card, row and the sell/drop/transfer/delete flows. */
const ItemRemoveSection = ({
  item,
  draftValue,
  draftValueCurrency,
  otherCharacters,
  purse,
  isOpen,
  onToggleOpen,
  busy,
  removeLoading,
  transferLoading,
  deleteLoading,
  onSell,
  onDrop,
  onTransfer,
  onDelete,
}: ItemRemoveSectionProps) => {
  const theme = useTheme();
  const [state, dispatch] = useReducer(
    removeReducer,
    item,
    createInitialRemoveState,
  );

  useEffect(() => {
    dispatch({ type: "SYNC_QUANTITY", quantity: item.quantity });
  }, [item.quantity]);

  const patch = (next: Partial<RemoveState>) =>
    dispatch({ type: "PATCH", patch: next });

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  const hasOtherCharacters = otherCharacters.length > 0;
  const removeKind: RemoveKind =
    state.removeKind === "transfer" && !hasOtherCharacters
      ? "sell"
      : state.removeKind;

  const sellQty = parseClampedPositiveInt(state.sellQtyText, item.quantity);
  const parsedSellAmount = parseNonNegative(state.sellAmountText);
  const sellCopper = amountToCopper(parsedSellAmount, state.sellCurrency);
  const quickAmounts =
    draftValue !== null && draftValue > 0
      ? (
          [
            ["50%", 0.5],
            ["100%", 1],
          ] as const
        ).map(([percent, ratio]) => {
          const amount = draftValue * sellQty * ratio;
          return {
            amount: formatDecimal(amount),
            currency: draftValueCurrency,
            label: `${percent} (${formatCoinAmount(toNonNegative(amount), draftValueCurrency)})`,
          };
        })
      : [];
  const dropQty = parseClampedPositiveInt(state.dropQtyText, item.quantity);

  const soleOtherCharacter =
    otherCharacters.length === 1 ? otherCharacters[0] : undefined;
  const effectiveTransferTargetId =
    state.transferTargetId ?? soleOtherCharacter?.character_id ?? null;
  const selectedTransferTarget =
    otherCharacters.find(
      (character) => character.character_id === effectiveTransferTargetId,
    ) ?? null;
  const validTransferTargetId = selectedTransferTarget?.character_id ?? null;

  const sellTarget = item.quantity > 1 ? String(sellQty) : "item";
  const sellButtonTitle =
    sellCopper > 0
      ? `Sell ${sellTarget} for ${formatCopperInDenomination(sellCopper, state.sellCurrency)}`
      : `Sell ${sellTarget}`;
  const dropButtonTitle = item.quantity > 1 ? `Drop ${dropQty}` : "Drop item";
  const removeSummary = isOpen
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

  const prefillSellPrice = () => {
    if (
      state.sellAmountText.trim().length === 0 &&
      draftValue !== null &&
      draftValue > 0
    ) {
      patch({
        sellAmountText: formatDecimal(draftValue * sellQty),
        sellCurrency: draftValueCurrency,
      });
    }
  };

  const handleToggleOpen = () => {
    if (!isOpen && removeKind === "sell") {
      prefillSellPrice();
    }
    onToggleOpen();
  };

  const handleSelectKind = (kind: RemoveKind) => {
    Keyboard.dismiss();
    dispatch({ type: "SELECT_KIND", kind });
    if (kind === "sell") {
      prefillSellPrice();
    }
  };

  const handleSell = () => {
    Keyboard.dismiss();
    const note = state.sellNote.trim();
    onSell(
      {
        quantity: sellQty,
        amount: parsedSellAmount,
        denomination: state.sellCurrency,
        addToPurse: state.addToPurse,
        note: note.length > 0 ? note : undefined,
      },
      () => dispatch({ type: "RESET_SELL" }),
    );
  };

  const handleDrop = () => {
    Keyboard.dismiss();
    const note = state.dropNote.trim();
    onDrop(
      { quantity: dropQty, note: note.length > 0 ? note : undefined },
      () => dispatch({ type: "RESET_DROP" }),
    );
  };

  const handleTransfer = () => {
    if (validTransferTargetId === null) {
      return;
    }
    Keyboard.dismiss();
    onTransfer(validTransferTargetId);
  };

  const handleDelete = () => {
    Keyboard.dismiss();
    onDelete();
  };

  return (
    <DisclosureCard>
      <DisclosureRow
        label="Remove item"
        summary={removeSummary}
        highlighted={isOpen}
        isOpen={isOpen}
        onPress={handleToggleOpen}
        testID="item-remove-row"
      />
      {isOpen ? (
        <DisclosureBody>
          <View style={chipRow}>
            {removeKindOptions.map(({ kind, label }) => (
              <BadgeChip
                key={kind}
                label={label}
                onPress={() => handleSelectKind(kind)}
                selected={removeKind === kind}
                color={kind === "delete" ? theme.colors.error : undefined}
                filled={kind === "delete" ? removeKind === kind : undefined}
                testID={`item-remove-${kind}`}
              />
            ))}
          </View>

          {removeKind === "sell" ? (
            <View style={{ gap: theme.spacing.sm }}>
              {item.quantity > 1 ? (
                <StackQuantityPicker
                  value={state.sellQtyText}
                  maxQuantity={item.quantity}
                  selectedQty={sellQty}
                  onChange={(value) =>
                    dispatch({
                      type: "SET_SELL_QTY_TEXT",
                      value,
                      unitValue: draftValue,
                      maxQuantity: item.quantity,
                    })
                  }
                  testIdPrefix="sell"
                />
              ) : null}
              <CoinInput
                amountText={state.sellAmountText}
                onChangeAmountText={(value) => patch({ sellAmountText: value })}
                currency={state.sellCurrency}
                onChangeCurrency={(value) => patch({ sellCurrency: value })}
                placeholder="Sale price"
                testIdPrefix="sell"
              />
              {quickAmounts.length > 0 ? (
                <View style={chipRow}>
                  {quickAmounts.map((option) => (
                    <BadgeChip
                      key={`sell-quick-${option.label}`}
                      label={option.label}
                      onPress={() =>
                        patch({
                          sellAmountText: option.amount,
                          sellCurrency: option.currency,
                        })
                      }
                      selected={
                        state.sellAmountText.trim() === option.amount &&
                        state.sellCurrency === option.currency
                      }
                    />
                  ))}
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
                  value={state.addToPurse}
                  onValueChange={(value) => patch({ addToPurse: value })}
                  paddingHorizontal={0}
                  paddingVertical={0}
                  switchAccessible={false}
                  testID="sell-add-purse-toggle"
                />
              ) : null}
              {state.addToPurse && purse !== null ? (
                <PursePreview
                  purse={purse}
                  direction="receive"
                  amountText={state.sellAmountText}
                  currency={state.sellCurrency}
                  label="After sale"
                />
              ) : null}
              <Input
                placeholder="Buyer / note (optional)"
                value={state.sellNote}
                onChangeText={(text) => patch({ sellNote: text })}
                testID="sell-note-input"
              />
              <Button
                title={sellButtonTitle}
                testID="confirm-sell-button"
                onPress={handleSell}
                loading={removeLoading}
                disabled={busy}
                fullWidth
              />
            </View>
          ) : null}

          {removeKind === "drop" ? (
            <View style={{ gap: theme.spacing.sm }}>
              {item.quantity > 1 ? (
                <StackQuantityPicker
                  value={state.dropQtyText}
                  maxQuantity={item.quantity}
                  selectedQty={dropQty}
                  onChange={(text) => patch({ dropQtyText: text })}
                  testIdPrefix="drop"
                />
              ) : null}
              <Input
                placeholder="Note (optional)"
                value={state.dropNote}
                onChangeText={(text) => patch({ dropNote: text })}
                testID="drop-note-input"
              />
              <Button
                title={dropButtonTitle}
                testID="confirm-drop-button"
                onPress={handleDrop}
                loading={removeLoading}
                disabled={busy}
                fullWidth
              />
            </View>
          ) : null}

          {removeKind === "transfer" && hasOtherCharacters ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View style={chipRow}>
                {otherCharacters.map((character) => (
                  <BadgeChip
                    key={`transfer-target-${character.character_id}`}
                    label={character.name}
                    onPress={() =>
                      patch({ transferTargetId: character.character_id })
                    }
                    selected={
                      character.character_id === effectiveTransferTargetId
                    }
                    testID={`transfer-target-${character.character_id}`}
                  />
                ))}
              </View>
              <Button
                title={
                  selectedTransferTarget !== null
                    ? `Transfer to ${selectedTransferTarget.name}`
                    : "Transfer"
                }
                testID="confirm-transfer-button"
                onPress={handleTransfer}
                loading={transferLoading}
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
                loading={deleteLoading}
                disabled={busy}
                fullWidth
                style={{ borderColor: theme.colors.error }}
              />
            </View>
          ) : null}
        </DisclosureBody>
      ) : null}
    </DisclosureCard>
  );
};

export default ItemRemoveSection;
