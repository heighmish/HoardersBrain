import Badge from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import Input, { type InputRef } from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import PursePreview from "@/components/PursePreview";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  receiveCharacterCurrency,
  spendCharacterCurrency,
  updateCharacterCurrency,
} from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  calculateTotalGoldValue,
  COIN_DENOMINATIONS,
  CoinDenomination,
  CoinPurse,
  deductFromPurse,
  formatCopperInDenomination,
  formatPurseSummary,
  purseToCopper,
} from "@/utils/currency";
import { formatSignedCopper } from "@/utils/ledger";
import {
  parseNonNegative,
  parseNonNegativeInt,
  toNonNegativeInt,
} from "@/utils/numbers";
import { router } from "expo-router";
import React, { useReducer, useRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type CurrencyMode = "spend" | "receive" | "edit";

interface CurrencySheetState {
  mode: CurrencyMode;
  spendAmountText: string;
  spendCurrency: CoinDenomination;
  spendNote: string;
  receiveAmountText: string;
  receiveCurrency: CoinDenomination;
  receiveNote: string;
  editDraft: Record<CoinDenomination, string>;
  editNote: string;
}

type CurrencySheetAction =
  | { type: "SET_MODE"; value: CurrencyMode }
  | { type: "SET_SPEND_AMOUNT"; value: string }
  | { type: "SET_SPEND_CURRENCY"; value: CoinDenomination }
  | { type: "SET_SPEND_NOTE"; value: string }
  | { type: "SET_RECEIVE_AMOUNT"; value: string }
  | { type: "SET_RECEIVE_CURRENCY"; value: CoinDenomination }
  | { type: "SET_RECEIVE_NOTE"; value: string }
  | {
      type: "SET_EDIT_COIN";
      currency: CoinDenomination;
      value: string;
    }
  | { type: "SET_EDIT_NOTE"; value: string };

const MODE_OPTIONS: readonly {
  id: CurrencyMode;
  label: string;
  testID: string;
}[] = [
  { id: "spend", label: "Spend", testID: "currency-mode-spend" },
  { id: "receive", label: "Receive", testID: "currency-mode-receive" },
  { id: "edit", label: "Edit", testID: "currency-mode-edit" },
];

const EDIT_COIN_ROWS: readonly (readonly {
  unit: CoinDenomination;
  key: keyof CoinPurse;
  label: string;
}[])[] = [
  [
    { unit: "pp", key: "platinum", label: "Platinum" },
    { unit: "gp", key: "gold", label: "Gold" },
  ],
  [
    { unit: "sp", key: "silver", label: "Silver" },
    { unit: "cp", key: "copper", label: "Copper" },
  ],
];

interface SheetCoinInputProps {
  amountText: string;
  onChangeAmountText: (value: string) => void;
  currency: CoinDenomination;
  onChangeCurrency: (value: CoinDenomination) => void;
  testIdPrefix: string;
}

// Two rows — 44 + 8 + 44 = 96dp — so Spend and Receive match Edit's 2×2 grid.
const SheetCoinInput: React.FC<SheetCoinInputProps> = ({
  amountText,
  onChangeAmountText,
  currency,
  onChangeCurrency,
  testIdPrefix,
}) => {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Input
        keyboardType="decimal-pad"
        placeholder="Amount"
        value={amountText}
        onChangeText={onChangeAmountText}
        testID={`${testIdPrefix}-amount-input`}
        style={{
          backgroundColor: theme.colors.background,
          minHeight: theme.layout.touchMin,
          paddingVertical: theme.spacing.xs,
          textAlignVertical: "center",
          fontVariant: ["tabular-nums"],
        }}
      />
      <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
        {COIN_DENOMINATIONS.map((unit) => {
          const selected = currency === unit;
          return (
            <Pressable
              key={`${testIdPrefix}-unit-${unit}`}
              onPress={() => onChangeCurrency(unit)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: theme.layout.touchMin,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: theme.radius.md,
                borderCurve: "continuous",
                borderWidth: 1,
                backgroundColor: selected
                  ? theme.colors.accent
                  : theme.colors.background,
                borderColor: selected
                  ? theme.colors.accent
                  : theme.colors.border,
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
              testID={`${testIdPrefix}-unit-${unit}`}
            >
              <ThemedText
                variant="subhead"
                style={{
                  fontWeight: "600",
                  color: selected ? theme.colors.accentText : theme.colors.text,
                }}
              >
                {unit}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

interface CurrencySheetInitial {
  platinum: number;
  gold: number;
  silver: number;
  copper: number;
}

const createInitialState = (
  initial: CurrencySheetInitial,
): CurrencySheetState => ({
  mode: "spend",
  spendAmountText: "",
  spendCurrency: "gp",
  spendNote: "",
  receiveAmountText: "",
  receiveCurrency: "gp",
  receiveNote: "",
  editDraft: {
    pp: String(toNonNegativeInt(initial.platinum)),
    gp: String(toNonNegativeInt(initial.gold)),
    sp: String(toNonNegativeInt(initial.silver)),
    cp: String(toNonNegativeInt(initial.copper)),
  },
  editNote: "",
});

const currencyReducer = (
  state: CurrencySheetState,
  action: CurrencySheetAction,
): CurrencySheetState => {
  switch (action.type) {
    case "SET_MODE":
      return { ...state, mode: action.value };
    case "SET_SPEND_AMOUNT":
      return { ...state, spendAmountText: action.value };
    case "SET_SPEND_CURRENCY":
      return { ...state, spendCurrency: action.value };
    case "SET_SPEND_NOTE":
      return { ...state, spendNote: action.value };
    case "SET_RECEIVE_AMOUNT":
      return { ...state, receiveAmountText: action.value };
    case "SET_RECEIVE_CURRENCY":
      return { ...state, receiveCurrency: action.value };
    case "SET_RECEIVE_NOTE":
      return { ...state, receiveNote: action.value };
    case "SET_EDIT_COIN":
      return {
        ...state,
        editDraft: {
          ...state.editDraft,
          [action.currency]: action.value,
        },
      };
    case "SET_EDIT_NOTE":
      return { ...state, editNote: action.value };
    default:
      return state;
  }
};

const UpdateCurrencySheet = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const character = useSelectedCharacter();
  const characterQuery = useCharacter(character.id);

  if (characterQuery.status === "error") {
    return (
      <View
        style={{
          backgroundColor: theme.colors.surface,
          padding: theme.spacing.md,
          paddingBottom: insets.bottom + theme.spacing.lg,
        }}
      >
        <ThemedText variant="body">
          Failed to load currency information
        </ThemedText>
      </View>
    );
  }

  if (characterQuery.status !== "ready") {
    return null;
  }

  return (
    <CurrencyForm
      key={character.id}
      initial={characterQuery.data}
      characterId={character.id}
    />
  );
};

interface CurrencyFormProps {
  initial: CurrencySheetInitial;
  characterId: number;
}

const CurrencyForm: React.FC<CurrencyFormProps> = ({
  initial,
  characterId,
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const db = useDatabase();
  const editInputRefs = useRef<
    Partial<Record<CoinDenomination, InputRef | null>>
  >({});
  const [state, dispatch] = useReducer(
    currencyReducer,
    initial,
    createInitialState,
  );
  const { submitting, error, run, clearError } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const purse: CoinPurse = {
    platinum: initial.platinum,
    gold: initial.gold,
    silver: initial.silver,
    copper: initial.copper,
  };

  const parsedSpendAmount = parseNonNegative(state.spendAmountText);
  const parsedReceiveAmount = parseNonNegative(state.receiveAmountText);
  const spendCopper = amountToCopper(parsedSpendAmount, state.spendCurrency);
  const receiveCopper = amountToCopper(
    parsedReceiveAmount,
    state.receiveCurrency,
  );
  const spendPreview =
    spendCopper > 0
      ? deductFromPurse(purse, parsedSpendAmount, state.spendCurrency)
      : null;
  const spendInsufficient = spendPreview?.status === "insufficient";

  const editedPurse = {
    platinum: parseNonNegativeInt(state.editDraft.pp),
    gold: parseNonNegativeInt(state.editDraft.gp),
    silver: parseNonNegativeInt(state.editDraft.sp),
    copper: parseNonNegativeInt(state.editDraft.cp),
  };
  const editChanged =
    editedPurse.platinum !== purse.platinum ||
    editedPurse.gold !== purse.gold ||
    editedPurse.silver !== purse.silver ||
    editedPurse.copper !== purse.copper;
  const editCopperDelta = purseToCopper(editedPurse) - purseToCopper(purse);

  const submitSpend = () => {
    run(async () => {
      await spendCharacterCurrency(db, characterId, {
        amount: parsedSpendAmount,
        denomination: state.spendCurrency,
        note: state.spendNote,
      });
      router.back();
    }, "Failed to spend currency.");
  };

  const submitReceive = () => {
    run(async () => {
      await receiveCharacterCurrency(db, characterId, {
        amount: parsedReceiveAmount,
        denomination: state.receiveCurrency,
        note: state.receiveNote,
      });
      router.back();
    }, "Failed to receive currency.");
  };

  const submitEdit = () => {
    if (!editChanged) {
      return;
    }
    run(async () => {
      await updateCharacterCurrency(
        db,
        characterId,
        editedPurse,
        state.editNote,
      );
      router.back();
    }, "Failed to update currency.");
  };

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  // On iOS, ScrollView must be the direct root of a fitToContents formSheet so
  // native detent sizing doesn't collapse behind a KeyboardAvoidingView wrapper.
  const sheetContent = (
    <ScrollView
      style={{ backgroundColor: theme.colors.surface }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: theme.spacing.md,
        paddingBottom: insets.bottom + theme.spacing.lg,
        gap: theme.spacing.md,
      }}
    >
      <View style={{ gap: theme.spacing.xs }}>
        <ThemedText variant="headline">Currency</ThemedText>
        <ThemedText variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
          Purse: {formatPurseSummary(purse)} ·{" "}
          {calculateTotalGoldValue(purse).toFixed(2)} gp
        </ThemedText>
      </View>

      <View style={chipRow}>
        {MODE_OPTIONS.map((option) => {
          const selected = state.mode === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => {
                Keyboard.dismiss();
                clearError();
                dispatch({ type: "SET_MODE", value: option.id });
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => ({
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
              testID={option.testID}
            >
              <Badge
                text={option.label}
                color={selected ? theme.colors.accent : theme.colors.border}
                filled={selected}
              />
            </Pressable>
          );
        })}
      </View>

      {state.mode === "spend" ? (
        <View style={{ gap: theme.spacing.md }}>
          <SheetCoinInput
            amountText={state.spendAmountText}
            onChangeAmountText={(value) =>
              dispatch({ type: "SET_SPEND_AMOUNT", value })
            }
            currency={state.spendCurrency}
            onChangeCurrency={(value) =>
              dispatch({ type: "SET_SPEND_CURRENCY", value })
            }
            testIdPrefix="currency-spend"
          />
          <PursePreview
            purse={purse}
            direction="spend"
            amountText={state.spendAmountText}
            currency={state.spendCurrency}
            label="After spending"
            onUseAvailable={(amount, nextCurrency) => {
              dispatch({ type: "SET_SPEND_AMOUNT", value: amount });
              dispatch({ type: "SET_SPEND_CURRENCY", value: nextCurrency });
            }}
          />
          <Input
            placeholder="Reason / service (optional)"
            value={state.spendNote}
            onChangeText={(text) =>
              dispatch({ type: "SET_SPEND_NOTE", value: text })
            }
            testID="currency-spend-note-input"
            style={{
              backgroundColor: theme.colors.background,
              minHeight: theme.layout.touchMin,
              paddingVertical: theme.spacing.xs,
              textAlignVertical: "center",
            }}
          />
          <Button
            title={
              spendCopper > 0
                ? `Spend ${formatCopperInDenomination(spendCopper, state.spendCurrency)}`
                : "Spend"
            }
            onPress={submitSpend}
            loading={submitting}
            disabled={
              submitting || spendCopper <= 0 || spendInsufficient === true
            }
            testID="currency-spend-submit"
            fullWidth
          />
        </View>
      ) : null}

      {state.mode === "receive" ? (
        <View style={{ gap: theme.spacing.md }}>
          <SheetCoinInput
            amountText={state.receiveAmountText}
            onChangeAmountText={(value) =>
              dispatch({ type: "SET_RECEIVE_AMOUNT", value })
            }
            currency={state.receiveCurrency}
            onChangeCurrency={(value) =>
              dispatch({ type: "SET_RECEIVE_CURRENCY", value })
            }
            testIdPrefix="currency-receive"
          />
          <PursePreview
            purse={purse}
            direction="receive"
            amountText={state.receiveAmountText}
            currency={state.receiveCurrency}
            label="After receiving"
          />
          <Input
            placeholder="Source (optional)"
            value={state.receiveNote}
            onChangeText={(text) =>
              dispatch({ type: "SET_RECEIVE_NOTE", value: text })
            }
            testID="currency-receive-note-input"
            style={{
              backgroundColor: theme.colors.background,
              minHeight: theme.layout.touchMin,
              paddingVertical: theme.spacing.xs,
              textAlignVertical: "center",
            }}
          />
          <Button
            title={
              receiveCopper > 0
                ? `Receive ${formatCopperInDenomination(receiveCopper, state.receiveCurrency)}`
                : "Receive"
            }
            onPress={submitReceive}
            loading={submitting}
            disabled={submitting || receiveCopper <= 0}
            testID="currency-receive-submit"
            fullWidth
          />
        </View>
      ) : null}

      {state.mode === "edit" ? (
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ gap: theme.spacing.sm }}>
            {EDIT_COIN_ROWS.map((row) => (
              <View
                key={row.map((coin) => coin.unit).join("-")}
                style={{ flexDirection: "row", gap: theme.spacing.sm }}
              >
                {row.map((coin) => {
                  const isChanged = editedPurse[coin.key] !== purse[coin.key];
                  return (
                    <Pressable
                      key={coin.unit}
                      accessible={false}
                      onPress={() => editInputRefs.current[coin.unit]?.focus()}
                      style={({ pressed }) => ({
                        flex: 1,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: theme.spacing.xs,
                        backgroundColor: theme.colors.background,
                        borderColor: isChanged
                          ? theme.colors.accent
                          : theme.colors.border,
                        borderWidth: 1,
                        borderRadius: theme.radius.md,
                        borderCurve: "continuous",
                        paddingHorizontal: theme.spacing.md,
                        minHeight: theme.layout.touchMin,
                        opacity: pressed ? theme.opacity.pressed : 1,
                      })}
                    >
                      <Input
                        ref={(node) => {
                          editInputRefs.current[coin.unit] = node;
                        }}
                        keyboardType="number-pad"
                        value={state.editDraft[coin.unit]}
                        onChangeText={(value) =>
                          dispatch({
                            type: "SET_EDIT_COIN",
                            currency: coin.unit,
                            value,
                          })
                        }
                        placeholder="0"
                        accessibilityLabel={coin.label}
                        testID={`currency-edit-${coin.unit}-input`}
                        style={{
                          flex: 1,
                          alignSelf: "stretch",
                          borderWidth: 0,
                          backgroundColor: "transparent",
                          paddingHorizontal: 0,
                          paddingVertical: theme.spacing.xs,
                          textAlignVertical: "center",
                          fontVariant: ["tabular-nums"],
                        }}
                      />
                      <ThemedText
                        variant="subhead"
                        style={{ fontWeight: "600", flexShrink: 0 }}
                      >
                        {coin.unit}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
          {editChanged ? (
            <ThemedText
              variant="caption"
              style={{ fontVariant: ["tabular-nums"] }}
              testID="currency-edit-preview"
            >
              After editing: {formatPurseSummary(editedPurse)}
              {editCopperDelta !== 0 ? (
                <ThemedText
                  variant="caption"
                  style={{
                    color:
                      editCopperDelta > 0
                        ? theme.colors.success
                        : theme.colors.error,
                    fontWeight: "600",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {" "}
                  ({formatSignedCopper(editCopperDelta)})
                </ThemedText>
              ) : null}
            </ThemedText>
          ) : null}
          <Input
            placeholder="Note (optional)"
            value={state.editNote}
            onChangeText={(text) =>
              dispatch({ type: "SET_EDIT_NOTE", value: text })
            }
            testID="currency-edit-note-input"
            style={{
              backgroundColor: theme.colors.background,
              minHeight: theme.layout.touchMin,
              paddingVertical: theme.spacing.xs,
              textAlignVertical: "center",
            }}
          />
          <Button
            title="Save"
            onPress={submitEdit}
            loading={submitting}
            disabled={submitting || !editChanged}
            testID="update-currency-button"
            fullWidth
          />
        </View>
      ) : null}

      {error !== null && (
        <ThemedText variant="caption" style={{ color: theme.colors.error }}>
          {error}
        </ThemedText>
      )}
    </ScrollView>
  );

  if (Platform.OS === "android") {
    return (
      <KeyboardAvoidingView
        behavior="height"
        style={{ backgroundColor: theme.colors.surface }}
      >
        {sheetContent}
      </KeyboardAvoidingView>
    );
  }

  return sheetContent;
};

export default UpdateCurrencySheet;
