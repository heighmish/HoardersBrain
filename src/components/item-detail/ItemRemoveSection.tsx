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
import { type RemoveKind, useItemRemoveState } from "@/hooks/useItemRemoveState";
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
import { Keyboard, View } from "react-native";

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
  const [state, dispatch] = useItemRemoveState(item);

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  const hasOtherCharacters = otherCharacters.length > 0;
  const removeKind: RemoveKind =
    state.mode === "transfer" && !hasOtherCharacters ? "sell" : state.mode;

  const sellQty = parseClampedPositiveInt(state.sell.qtyText, item.quantity);
  const parsedSellAmount = parseNonNegative(state.sell.amountText);
  const sellCopper = amountToCopper(parsedSellAmount, state.sell.currency);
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
  const dropQty = parseClampedPositiveInt(state.drop.qtyText, item.quantity);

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
      ? `Sell ${sellTarget} for ${formatCopperInDenomination(sellCopper, state.sell.currency)}`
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

  const handleToggleOpen = () => {
    if (!isOpen) {
      dispatch({
        type: "OPEN_PREFILL",
        effectiveMode: removeKind,
        draftValue,
        draftValueCurrency,
        maxQuantity: item.quantity,
      });
    }
    onToggleOpen();
  };

  const handleSelectKind = (kind: RemoveKind) => {
    Keyboard.dismiss();
    dispatch({
      type: "SELECT_MODE",
      mode: kind,
      draftValue,
      draftValueCurrency,
      maxQuantity: item.quantity,
    });
  };

  const handleSell = () => {
    Keyboard.dismiss();
    const note = state.sell.note.trim();
    onSell(
      {
        quantity: sellQty,
        amount: parsedSellAmount,
        denomination: state.sell.currency,
        addToPurse: state.sell.addToPurse,
        note: note.length > 0 ? note : undefined,
      },
      () => dispatch({ type: "RESET_SELL" }),
    );
  };

  const handleDrop = () => {
    Keyboard.dismiss();
    const note = state.drop.note.trim();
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
                  value={state.sell.qtyText}
                  maxQuantity={item.quantity}
                  selectedQty={sellQty}
                  onChange={(value) =>
                    dispatch({
                      type: "SET_SELL_QTY",
                      value,
                      unitValue: draftValue,
                      maxQuantity: item.quantity,
                    })
                  }
                  testIdPrefix="sell"
                />
              ) : null}
              <CoinInput
                amountText={state.sell.amountText}
                onChangeAmountText={(value) =>
                  dispatch({ type: "SET_SELL_AMOUNT", value })
                }
                currency={state.sell.currency}
                onChangeCurrency={(value) =>
                  dispatch({ type: "SET_SELL_CURRENCY", value })
                }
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
                        dispatch({
                          type: "APPLY_QUICK_PRICE",
                          amount: option.amount,
                          currency: option.currency,
                        })
                      }
                      selected={
                        state.sell.amountText.trim() === option.amount &&
                        state.sell.currency === option.currency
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
                  value={state.sell.addToPurse}
                  onValueChange={(value) =>
                    dispatch({ type: "SET_ADD_TO_PURSE", value })
                  }
                  paddingHorizontal={0}
                  paddingVertical={0}
                  switchAccessible={false}
                  testID="sell-add-purse-toggle"
                />
              ) : null}
              {state.sell.addToPurse && purse !== null ? (
                <PursePreview
                  purse={purse}
                  direction="receive"
                  amountText={state.sell.amountText}
                  currency={state.sell.currency}
                  label="After sale"
                />
              ) : null}
              <Input
                placeholder="Buyer / note (optional)"
                value={state.sell.note}
                onChangeText={(text) =>
                  dispatch({ type: "SET_SELL_NOTE", value: text })
                }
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
                  value={state.drop.qtyText}
                  maxQuantity={item.quantity}
                  selectedQty={dropQty}
                  onChange={(text) =>
                    dispatch({ type: "SET_DROP_QTY", value: text })
                  }
                  testIdPrefix="drop"
                />
              ) : null}
              <Input
                placeholder="Note (optional)"
                value={state.drop.note}
                onChangeText={(text) =>
                  dispatch({ type: "SET_DROP_NOTE", value: text })
                }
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
                      dispatch({
                        type: "SET_TRANSFER_TARGET",
                        characterId: character.character_id,
                      })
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
