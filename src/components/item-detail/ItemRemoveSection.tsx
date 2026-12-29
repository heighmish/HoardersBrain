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
import { useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

type RemoveKind = "sell" | "drop" | "transfer" | "delete";

type RemoveActionKind = "remove" | "transfer" | "delete";

/**
 * Keep a stack quantity field in range on read: a live stack shrink (use,
 * partial remove) never leaves a stale out-of-range value on screen, while a
 * blank field stays blank so the stepper does not invent a quantity.
 */
const clampQtyTextToMax = (text: string, max: number): string =>
  Number.parseInt(text, 10) > max ? String(Math.max(1, max)) : text;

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
        variant="inset"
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

interface SellPanelProps {
  item: Item;
  draftValue: number | null;
  draftValueCurrency: CoinDenomination;
  purse: CoinPurse;
  system: CurrencySystem;
  busy: boolean;
  isLoading: (kind: RemoveActionKind) => boolean;
  onRemove: (removal: ItemRemoval) => Promise<boolean>;
}

/**
 * Sell flow. Mounted only while the disclosure is open on the sell tab, so its
 * draft (quantity, price, note) seeds itself on mount and resets on unmount.
 */
const SellPanel = ({
  item,
  draftValue,
  draftValueCurrency,
  purse,
  system,
  busy,
  isLoading,
  onRemove,
}: SellPanelProps) => {
  const prefillValue =
    draftValue !== null && draftValue > 0 ? draftValue : null;
  const [qtyText, setQtyText] = useState("1");
  const [amountText, setAmountText] = useState(() =>
    prefillValue !== null ? formatDecimal(prefillValue) : "",
  );
  const [currency, setCurrency] = useState<CoinDenomination>(() =>
    prefillValue !== null
      ? draftValueCurrency
      : (item.value_currency ?? system.primaryDenomination),
  );
  const [addToPurse, setAddToPurse] = useState(true);
  const [note, setNote] = useState("");

  const effectiveQtyText = clampQtyTextToMax(qtyText, item.quantity);
  const sellQty = parseClampedPositiveInt(effectiveQtyText, item.quantity);
  const parsedSellAmount = parseNonNegative(amountText);
  const sellBase = amountToBase(system, parsedSellAmount, currency);
  const quickAmounts =
    prefillValue !== null
      ? (
          [
            ["50%", 0.5],
            ["100%", 1],
          ] as const
        ).map(([percent, ratio]) => {
          const amount = prefillValue * sellQty * ratio;
          return {
            amount: formatDecimal(amount),
            currency: draftValueCurrency,
            label: `${percent} (${formatCoinAmount(toNonNegative(amount), draftValueCurrency)})`,
          };
        })
      : [];
  const sellTarget = item.quantity > 1 ? String(sellQty) : "item";
  const sellButtonTitle =
    sellBase > 0
      ? `Sell ${sellTarget} for ${formatBaseInDenomination(
          system,
          sellBase,
          currency,
        )}`
      : `Sell ${sellTarget}`;

  const handleQtyChange = (value: string) => {
    const nextQty = parseClampedPositiveInt(value, item.quantity);
    const trimmedAmount = amountText.trim();
    let nextAmount = amountText;
    if (prefillValue !== null) {
      // Keep quick-picked (100% or 50%) prices in step with quantity without
      // overwriting a custom price the user typed themselves.
      for (const ratio of [1, 0.5] as const) {
        if (trimmedAmount === formatDecimal(prefillValue * sellQty * ratio)) {
          nextAmount = formatDecimal(prefillValue * nextQty * ratio);
          break;
        }
      }
    }
    setQtyText(value);
    setAmountText(nextAmount);
  };

  const handleSell = () => {
    Keyboard.dismiss();
    const trimmedNote = note.trim();
    void onRemove({
      kind: "sold",
      quantity: sellQty,
      amount: parsedSellAmount,
      denomination: currency,
      addToPurse,
      note: trimmedNote.length > 0 ? trimmedNote : undefined,
    });
  };

  return (
    <View style={styles.stack}>
      {item.quantity > 1 ? (
        <StackQuantityPicker
          value={effectiveQtyText}
          maxQuantity={item.quantity}
          selectedQty={sellQty}
          onChange={handleQtyChange}
          testIdPrefix="sell"
          label="Sell quantity"
        />
      ) : null}
      <CoinInput
        amountText={amountText}
        onChangeAmountText={setAmountText}
        currency={currency}
        onChangeCurrency={setCurrency}
        system={system}
        placeholder="Sale price"
        testIdPrefix="sell"
        inputVariant="inset"
      />
      {quickAmounts.length > 0 ? (
        <ChipGroup>
          {quickAmounts.map((option) => (
            <BadgeChip
              key={`sell-quick-${option.label}`}
              label={option.label}
              onPress={() => {
                setAmountText(option.amount);
                setCurrency(option.currency);
              }}
              selected={
                amountText.trim() === option.amount &&
                currency === option.currency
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
          value={addToPurse}
          onValueChange={setAddToPurse}
          flush
          testID="sell-add-purse-toggle"
        />
      ) : null}
      {addToPurse ? (
        <PursePreview
          purse={purse}
          direction="receive"
          amountText={amountText}
          currency={currency}
          system={system}
          label="After sale"
        />
      ) : null}
      <Input
        variant="inset"
        placeholder="Buyer / note (optional)"
        value={note}
        onChangeText={setNote}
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
  );
};

interface DropPanelProps {
  item: Item;
  busy: boolean;
  isLoading: (kind: RemoveActionKind) => boolean;
  onRemove: (removal: ItemRemoval) => Promise<boolean>;
}

/** Drop flow. Mounted only while the disclosure is open on the drop tab. */
const DropPanel = ({ item, busy, isLoading, onRemove }: DropPanelProps) => {
  const [qtyText, setQtyText] = useState("1");
  const [note, setNote] = useState("");

  const effectiveQtyText = clampQtyTextToMax(qtyText, item.quantity);
  const dropQty = parseClampedPositiveInt(effectiveQtyText, item.quantity);
  const dropButtonTitle = item.quantity > 1 ? `Drop ${dropQty}` : "Drop item";

  const handleDrop = () => {
    Keyboard.dismiss();
    const trimmedNote = note.trim();
    void onRemove({
      kind: "dropped",
      quantity: dropQty,
      note: trimmedNote.length > 0 ? trimmedNote : undefined,
    });
  };

  return (
    <View style={styles.stack}>
      {item.quantity > 1 ? (
        <StackQuantityPicker
          value={effectiveQtyText}
          maxQuantity={item.quantity}
          selectedQty={dropQty}
          onChange={setQtyText}
          testIdPrefix="drop"
          label="Drop quantity"
        />
      ) : null}
      <Input
        variant="inset"
        placeholder="Note (optional)"
        value={note}
        onChangeText={setNote}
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
  );
};

interface TransferPanelProps {
  otherCharacters: Character[];
  busy: boolean;
  isLoading: (kind: RemoveActionKind) => boolean;
  onTransfer: (targetCharacterId: number) => Promise<boolean>;
}

/** Transfer flow. Mounted only while the disclosure is open on transfer. */
const TransferPanel = ({
  otherCharacters,
  busy,
  isLoading,
  onTransfer,
}: TransferPanelProps) => {
  const soleOtherCharacter =
    otherCharacters.length === 1 ? otherCharacters[0] : null;
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(
    () => soleOtherCharacter?.character_id ?? null,
  );

  // Auto-select only when there is a sole other character; deleting a chosen
  // target clears the selection instead of silently switching recipients.
  const selectedTransferTarget =
    otherCharacters.find(
      (character) => character.character_id === selectedTargetId,
    ) ??
    soleOtherCharacter ??
    null;
  const validTransferTargetId = selectedTransferTarget?.character_id ?? null;

  const handleTransfer = () => {
    if (validTransferTargetId === null) {
      return;
    }
    Keyboard.dismiss();
    void onTransfer(validTransferTargetId);
  };

  return (
    <View style={styles.stack}>
      <ChipRadioGroup
        options={otherCharacters.map((character) => ({
          value: character.character_id,
          label: character.name,
        }))}
        value={validTransferTargetId}
        onChange={setSelectedTargetId}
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
  );
};

interface DeletePanelProps {
  busy: boolean;
  isLoading: (kind: RemoveActionKind) => boolean;
  onDelete: () => Promise<boolean>;
}

/** Delete flow. Mounted only while the disclosure is open on the delete tab. */
const DeletePanel = ({ busy, isLoading, onDelete }: DeletePanelProps) => {
  const handleDelete = () => {
    Keyboard.dismiss();
    void onDelete();
  };

  return (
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
  isLoading: (kind: RemoveActionKind) => boolean;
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
  const [mode, setMode] = useState<RemoveKind>("sell");

  const hasOtherCharacters = otherCharacters.length > 0;
  const activeMode: RemoveKind =
    mode === "transfer" && !hasOtherCharacters ? "sell" : mode;

  const removeSummary = isOpen
    ? `${activeMode.charAt(0).toUpperCase()}${activeMode.slice(1)}`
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

  const handleSelectKind = (kind: RemoveKind) => {
    Keyboard.dismiss();
    setMode(kind);
  };

  return (
    <DisclosureCard>
      <Disclosure
        label="Remove item"
        summary={removeSummary}
        highlighted={isOpen}
        isOpen={isOpen}
        onToggle={onToggleOpen}
        testID="item-remove-row"
      >
        <ChipRadioGroup
          options={removeKindOptions}
          value={activeMode}
          onChange={handleSelectKind}
          testIdPrefix="item-remove"
        />

        {/* Only the active tab's panel is mounted, so its draft resets on
            collapse or a tab switch without effects or reset actions. */}
        {activeMode === "sell" ? (
          <SellPanel
            item={item}
            draftValue={draftValue}
            draftValueCurrency={draftValueCurrency}
            purse={purse}
            system={system}
            busy={busy}
            isLoading={isLoading}
            onRemove={onRemove}
          />
        ) : null}

        {activeMode === "drop" ? (
          <DropPanel
            item={item}
            busy={busy}
            isLoading={isLoading}
            onRemove={onRemove}
          />
        ) : null}

        {activeMode === "transfer" ? (
          <TransferPanel
            otherCharacters={otherCharacters}
            busy={busy}
            isLoading={isLoading}
            onTransfer={onTransfer}
          />
        ) : null}

        {activeMode === "delete" ? (
          <DeletePanel busy={busy} isLoading={isLoading} onDelete={onDelete} />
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
