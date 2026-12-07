import { BadgeChip, ChipGroup, ChipRadioGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  Disclosure,
  DisclosureCard,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import { BoundedIntStepper } from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import PursePreview from "@/components/PursePreview";
import { spacing } from "@/constants/theme";
import type { Character, Item } from "@/db/schema";
import type { ItemRemoval } from "@/db/repositories";
import type { ActionKind } from "@/hooks/useItemDetailState";
import {
  type RemoveKind,
  useItemRemoveState,
} from "@/hooks/useItemRemoveState";
import { useTheme } from "@/stores/ThemeContext";
import {
  CoinDenomination,
  CoinPurse,
  CurrencySystem,
  amountToBase,
  formatBaseInDenomination,
  formatCoinAmount,
  formatPurseSummary,
} from "@/utils/currency";
import {
  formatDecimal,
  parseClampedPositiveInt,
  parseNonNegative,
  toNonNegative,
} from "@/utils/numbers";
import { Keyboard, StyleSheet, View } from "react-native";

interface StackQuantityPickerProps {
  value: string;
  maxQuantity: number;
  selectedQty: number;
  onChange: (text: string) => void;
  testIdPrefix: "sell" | "drop";
  label: string;
}

const StackQuantityPicker = ({
  value,
  maxQuantity,
  selectedQty,
  onChange,
  testIdPrefix,
  label,
}: StackQuantityPickerProps) => {
  return (
    <View style={styles.stack}>
      <BoundedIntStepper
        label={label}
        value={value}
        max={maxQuantity}
        onChange={onChange}
        testID={`${testIdPrefix}-quantity-input`}
      />
      <ChipGroup>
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
      </ChipGroup>
    </View>
  );
};

interface ItemRemoveSectionProps {
  item: Item;
  draftValue: number | null;
  draftValueCurrency: CoinDenomination;
  otherCharacters: Character[];
  purse: CoinPurse;
  system: CurrencySystem;
  isOpen: boolean;
  onToggleOpen: () => void;
  busy: boolean;
  isLoading: (kind: ActionKind) => boolean;
  onRemove: (removal: ItemRemoval) => Promise<boolean>;
  onTransfer: (targetCharacterId: number) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}

/** Remove-item disclosure: card, row and the sell/drop/transfer/delete flows. */
const ItemRemoveSection = ({
  item,
  draftValue,
  draftValueCurrency,
  otherCharacters,
  purse,
  system,
  isOpen,
  onToggleOpen,
  busy,
  isLoading,
  onRemove,
  onTransfer,
  onDelete,
}: ItemRemoveSectionProps) => {
  const theme = useTheme();
  const [state, dispatch] = useItemRemoveState(
    item,
    system.primaryDenomination,
  );

  const hasOtherCharacters = otherCharacters.length > 0;
  const removeKind: RemoveKind =
    state.mode === "transfer" && !hasOtherCharacters ? "sell" : state.mode;

  const sellQty = parseClampedPositiveInt(state.sell.qtyText, item.quantity);
  const parsedSellAmount = parseNonNegative(state.sell.amountText);
  const sellBase = amountToBase(system, parsedSellAmount, state.sell.currency);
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
    sellBase > 0
      ? `Sell ${sellTarget} for ${formatBaseInDenomination(
          system,
          sellBase,
          state.sell.currency,
        )}`
      : `Sell ${sellTarget}`;
  const dropButtonTitle = item.quantity > 1 ? `Drop ${dropQty}` : "Drop item";
  const removeSummary = isOpen
    ? `${removeKind.charAt(0).toUpperCase()}${removeKind.slice(1)}`
    : "Sell, drop…";

  const removeKindOptions: {
    value: RemoveKind;
    label: string;
    color?: string;
    textColor?: string;
  }[] = [
    { value: "sell", label: "Sell" },
    { value: "drop", label: "Drop" },
    ...(hasOtherCharacters
      ? [{ value: "transfer" as const, label: "Transfer" }]
      : []),
    {
      value: "delete",
      label: "Delete",
      color: theme.colors.error,
      textColor: theme.colors.accentText,
    },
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
    void onRemove({
      kind: "sold",
      quantity: sellQty,
      amount: parsedSellAmount,
      denomination: state.sell.currency,
      addToPurse: state.sell.addToPurse,
      note: note.length > 0 ? note : undefined,
    }).then((removed) => {
      if (removed) {
        dispatch({ type: "RESET_SELL" });
      }
    });
  };

  const handleDrop = () => {
    Keyboard.dismiss();
    const note = state.drop.note.trim();
    void onRemove({
      kind: "dropped",
      quantity: dropQty,
      note: note.length > 0 ? note : undefined,
    }).then((removed) => {
      if (removed) {
        dispatch({ type: "RESET_DROP" });
      }
    });
  };

  const handleTransfer = () => {
    if (validTransferTargetId === null) {
      return;
    }
    Keyboard.dismiss();
    void onTransfer(validTransferTargetId);
  };

  const handleDelete = () => {
    Keyboard.dismiss();
    void onDelete();
  };

  return (
    <DisclosureCard>
      <Disclosure
        label="Remove item"
        summary={removeSummary}
        highlighted={isOpen}
        isOpen={isOpen}
        onToggle={handleToggleOpen}
        testID="item-remove-row"
      >
        <ChipRadioGroup
          options={removeKindOptions}
          value={removeKind}
          onChange={handleSelectKind}
          testIdPrefix="item-remove"
        />

        {removeKind === "sell" ? (
          <View style={styles.stack}>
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
                label="Sell quantity"
              />
            ) : null}
            <CoinInput
              amountText={state.sell.amountText}
              onChangeAmountText={(amountText) =>
                dispatch({ type: "PATCH_SELL", patch: { amountText } })
              }
              currency={state.sell.currency}
              onChangeCurrency={(currency) =>
                dispatch({ type: "PATCH_SELL", patch: { currency } })
              }
              system={system}
              placeholder="Sale price"
              testIdPrefix="sell"
            />
            {quickAmounts.length > 0 ? (
              <ChipGroup>
                {quickAmounts.map((option) => (
                  <BadgeChip
                    key={`sell-quick-${option.label}`}
                    label={option.label}
                    onPress={() =>
                      dispatch({
                        type: "PATCH_SELL",
                        patch: {
                          amountText: option.amount,
                          currency: option.currency,
                        },
                      })
                    }
                    selected={
                      state.sell.amountText.trim() === option.amount &&
                      state.sell.currency === option.currency
                    }
                  />
                ))}
              </ChipGroup>
            ) : null}
            <ThemedText variant="caption" tabularNums>
              Purse: {formatPurseSummary(system, purse)}
            </ThemedText>
            {sellBase > 0 ? (
              <SwitchRow
                label="Add to purse"
                description="Turn off if coins go to party loot"
                value={state.sell.addToPurse}
                onValueChange={(addToPurse) =>
                  dispatch({ type: "PATCH_SELL", patch: { addToPurse } })
                }
                flush
                testID="sell-add-purse-toggle"
              />
            ) : null}
            {state.sell.addToPurse ? (
              <PursePreview
                purse={purse}
                direction="receive"
                amountText={state.sell.amountText}
                currency={state.sell.currency}
                system={system}
                label="After sale"
              />
            ) : null}
            <Input
              placeholder="Buyer / note (optional)"
              value={state.sell.note}
              onChangeText={(note) =>
                dispatch({ type: "PATCH_SELL", patch: { note } })
              }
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
          <View style={styles.stack}>
            {item.quantity > 1 ? (
              <StackQuantityPicker
                value={state.drop.qtyText}
                maxQuantity={item.quantity}
                selectedQty={dropQty}
                onChange={(qtyText) =>
                  dispatch({ type: "PATCH_DROP", patch: { qtyText } })
                }
                testIdPrefix="drop"
                label="Drop quantity"
              />
            ) : null}
            <Input
              placeholder="Note (optional)"
              value={state.drop.note}
              onChangeText={(note) =>
                dispatch({ type: "PATCH_DROP", patch: { note } })
              }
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
          <View style={styles.stack}>
            <ChipRadioGroup
              options={otherCharacters.map((character) => ({
                value: character.character_id,
                label: character.name,
              }))}
              value={effectiveTransferTargetId}
              onChange={(characterId) =>
                dispatch({ type: "SET_TRANSFER_TARGET", characterId })
              }
              testIdPrefix="transfer-target"
            />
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
          <View style={styles.stack}>
            <ThemedText variant="caption">
              Removes this item without changing your purse.
            </ThemedText>
            <Button
              title="Delete item"
              testID="delete-item-button"
              variant="destructiveOutline"
              onPress={handleDelete}
              loading={isLoading("delete")}
              disabled={busy}
              fullWidth
            />
          </View>
        ) : null}
      </Disclosure>
    </DisclosureCard>
  );
};

const styles = StyleSheet.create({
  stack: {
    gap: spacing.sm,
  },
});

export default ItemRemoveSection;
