import Badge from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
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
  CoinDenomination,
  CoinPurse,
  deductFromPurse,
  formatCopperInDenomination,
  formatPurseSummary,
} from "@/utils/currency";
import {
  NonNegativeInt,
  parseNonNegative,
  parseNonNegativeInt,
  toNonNegativeInt,
} from "@/utils/numbers";
import { router } from "expo-router";
import React, { useReducer } from "react";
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

type EditCoin = "platinum" | "gold" | "silver" | "copper";

type EditValues = Record<EditCoin, NonNegativeInt>;

interface CurrencySheetState {
  mode: CurrencyMode;
  spendAmountText: string;
  spendCurrency: CoinDenomination;
  spendNote: string;
  receiveAmountText: string;
  receiveCurrency: CoinDenomination;
  receiveNote: string;
  edit: EditValues;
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
  | { type: "SET_EDIT_COIN"; coin: EditCoin; value: string }
  | { type: "SET_EDIT_NOTE"; value: string };

const EDIT_COINS: readonly EditCoin[] = [
  "platinum",
  "gold",
  "silver",
  "copper",
];

const MODE_OPTIONS: readonly {
  id: CurrencyMode;
  label: string;
  testID: string;
}[] = [
  { id: "spend", label: "Spend", testID: "currency-mode-spend" },
  { id: "receive", label: "Receive", testID: "currency-mode-receive" },
  { id: "edit", label: "Edit", testID: "currency-mode-edit" },
];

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
  edit: {
    platinum: toNonNegativeInt(initial.platinum),
    gold: toNonNegativeInt(initial.gold),
    silver: toNonNegativeInt(initial.silver),
    copper: toNonNegativeInt(initial.copper),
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
        edit: {
          ...state.edit,
          [action.coin]: parseNonNegativeInt(action.value),
        },
      };
    case "SET_EDIT_NOTE":
      return { ...state, editNote: action.value };
    default:
      return state;
  }
};

const capitalize = (value: string): string =>
  `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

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
    run(async () => {
      await updateCharacterCurrency(
        db,
        characterId,
        state.edit,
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

  const adjustEditCoin = (coin: EditCoin, delta: number) => {
    dispatch({
      type: "SET_EDIT_COIN",
      coin,
      value: String(state.edit[coin] + delta),
    });
  };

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
            <CoinInput
              amountText={state.spendAmountText}
              onChangeAmountText={(value) =>
                dispatch({ type: "SET_SPEND_AMOUNT", value })
              }
              currency={state.spendCurrency}
              onChangeCurrency={(value) =>
                dispatch({ type: "SET_SPEND_CURRENCY", value })
              }
              placeholder="Amount"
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
            <CoinInput
              amountText={state.receiveAmountText}
              onChangeAmountText={(value) =>
                dispatch({ type: "SET_RECEIVE_AMOUNT", value })
              }
              currency={state.receiveCurrency}
              onChangeCurrency={(value) =>
                dispatch({ type: "SET_RECEIVE_CURRENCY", value })
              }
              placeholder="Amount"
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
            {EDIT_COINS.map((coin) => (
              <View key={`${coin}-update-view`} style={{ gap: theme.spacing.xs }}>
                <ThemedText variant="headline">{capitalize(coin)}</ThemedText>
                <NumericInput
                  buttonDecrement={() => adjustEditCoin(coin, -1)}
                  buttonIncrement={() => adjustEditCoin(coin, 1)}
                  placeholder={coin}
                  onChangeText={(text) =>
                    dispatch({ type: "SET_EDIT_COIN", coin, value: text })
                  }
                  value={state.edit[coin].toFixed(0)}
                  testID={`${coin}-input`}
                />
              </View>
            ))}
            <Input
              placeholder="Note (optional)"
              value={state.editNote}
              onChangeText={(text) =>
                dispatch({ type: "SET_EDIT_NOTE", value: text })
              }
              testID="currency-edit-note-input"
            />
            <Button
              title="Update"
              onPress={submitEdit}
              loading={submitting}
              disabled={submitting}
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
