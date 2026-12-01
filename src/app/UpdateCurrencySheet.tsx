import { BadgeChip } from "@/components/Basic/Badge";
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
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterItems } from "@/hooks/useCharacterItems";
import { useLayout } from "@/hooks/useLayout";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  COIN_DENOMINATIONS,
  CoinDenomination,
  CoinPurse,
  deductFromPurse,
  formatCopperInDenomination,
  formatPurseSummary,
  purseToCopper,
  sumItemCopperValue,
} from "@/utils/currency";
import { formatSignedCopper } from "@/utils/ledger";
import {
  parseNonNegative,
  parseNonNegativeInt,
  toNonNegativeInt,
} from "@/utils/numbers";
import { router } from "expo-router";
import React, { useMemo, useReducer, useRef } from "react";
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

type TransactionDirection = Exclude<CurrencyMode, "edit">;

interface CoinTxDraft {
  amountText: string;
  currency: CoinDenomination;
  note: string;
}

interface CurrencySheetState {
  mode: CurrencyMode;
  spend: CoinTxDraft;
  receive: CoinTxDraft;
  editDraft: Record<CoinDenomination, string>;
  editNote: string;
}

type CurrencySheetAction =
  | { type: "SET_MODE"; value: CurrencyMode }
  | {
      type: "SET_TRANSACTION";
      direction: TransactionDirection;
      patch: Partial<CoinTxDraft>;
    }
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

const TRANSACTION_COPY: Record<
  TransactionDirection,
  {
    previewLabel: string;
    notePlaceholder: string;
    actionVerb: string;
    failureMessage: string;
  }
> = {
  spend: {
    previewLabel: "After spending",
    notePlaceholder: "Reason / service (optional)",
    actionVerb: "Spend",
    failureMessage: "Failed to spend currency.",
  },
  receive: {
    previewLabel: "After receiving",
    notePlaceholder: "Source (optional)",
    actionVerb: "Receive",
    failureMessage: "Failed to receive currency.",
  },
};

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

type Theme = ReturnType<typeof useTheme>;

/** Shared field shell for the sheet's amount and note inputs. */
const sheetInputStyle = (theme: Theme) => ({
  backgroundColor: theme.colors.background,
  minHeight: theme.layout.touchMin,
  paddingVertical: theme.spacing.xs,
  textAlignVertical: "center" as const,
});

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
        style={{ ...sheetInputStyle(theme), fontVariant: ["tabular-nums"] }}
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

const createDraft = (): CoinTxDraft => ({
  amountText: "",
  currency: "gp",
  note: "",
});

const createInitialState = (
  initial: CurrencySheetInitial,
): CurrencySheetState => ({
  mode: "spend",
  spend: createDraft(),
  receive: createDraft(),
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
    case "SET_TRANSACTION": {
      const nextDraft = {
        ...state[action.direction],
        ...action.patch,
      };
      return {
        ...state,
        [action.direction]: nextDraft,
      };
    }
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
  const itemsQuery = useCharacterItems(character.id);
  const containersQuery = useCharacterContainers(character.id);
  const itemsReady = itemsQuery.isReady && containersQuery.isReady;
  const gearCopper = useMemo(() => {
    if (!itemsReady) {
      return 0;
    }
    const activeContainerIds = new Set(
      containersQuery.data.map((container) => container.storage_location_id),
    );
    const activeItems = itemsQuery.data.filter((item) =>
      activeContainerIds.has(item.storage_location_id),
    );
    return sumItemCopperValue(activeItems);
  }, [itemsReady, containersQuery.data, itemsQuery.data]);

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
      gearCopper={gearCopper}
      itemsReady={itemsReady}
    />
  );
};

interface CurrencyFormProps {
  initial: CurrencySheetInitial;
  characterId: number;
  gearCopper: number;
  itemsReady: boolean;
}

const CurrencyForm: React.FC<CurrencyFormProps> = ({
  initial,
  characterId,
  gearCopper,
  itemsReady,
}) => {
  const theme = useTheme();
  const { isCompactWidth, isLargeText, fontScale } = useLayout();
  const stackWealth = isLargeText || (isCompactWidth && fontScale > 1.1);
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
  const purseCopper = purseToCopper(purse);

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
  const editCopperDelta = purseToCopper(editedPurse) - purseCopper;

  const updateTransaction = (
    direction: TransactionDirection,
    patch: Partial<CoinTxDraft>,
  ) => {
    dispatch({ type: "SET_TRANSACTION", direction, patch });
  };

  const submitTransaction = (direction: TransactionDirection) => {
    const draft = state[direction];
    const input = {
      amount: parseNonNegative(draft.amountText),
      denomination: draft.currency,
      note: draft.note,
    };

    run(async () => {
      if (direction === "spend") {
        await spendCharacterCurrency(db, characterId, input);
      } else {
        await receiveCharacterCurrency(db, characterId, input);
      }
      router.back();
    }, TRANSACTION_COPY[direction].failureMessage);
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

  const renderTransactionPanel = (direction: TransactionDirection) => {
    const draft = state[direction];
    const copy = TRANSACTION_COPY[direction];
    const parsedAmount = parseNonNegative(draft.amountText);
    const copper = amountToCopper(parsedAmount, draft.currency);
    const insufficient =
      direction === "spend" &&
      copper > 0 &&
      deductFromPurse(purse, parsedAmount, draft.currency).status ===
        "insufficient";

    return (
      <View style={{ gap: theme.spacing.md }}>
        <SheetCoinInput
          amountText={draft.amountText}
          onChangeAmountText={(value) =>
            updateTransaction(direction, { amountText: value })
          }
          currency={draft.currency}
          onChangeCurrency={(value) =>
            updateTransaction(direction, { currency: value })
          }
          testIdPrefix={`currency-${direction}`}
        />
        <PursePreview
          purse={purse}
          direction={direction}
          amountText={draft.amountText}
          currency={draft.currency}
          label={copy.previewLabel}
          onUseAvailable={
            direction === "spend"
              ? (amount, nextCurrency) =>
                  updateTransaction(direction, {
                    amountText: amount,
                    currency: nextCurrency,
                  })
              : undefined
          }
        />
        <Input
          placeholder={copy.notePlaceholder}
          value={draft.note}
          onChangeText={(text) => updateTransaction(direction, { note: text })}
          testID={`currency-${direction}-note-input`}
          style={sheetInputStyle(theme)}
        />
        <Button
          title={
            copper > 0
              ? `${copy.actionVerb} ${formatCopperInDenomination(
                  copper,
                  draft.currency,
                )}`
              : copy.actionVerb
          }
          onPress={() => submitTransaction(direction)}
          loading={submitting}
          disabled={submitting || copper <= 0 || insufficient}
          testID={`currency-${direction}-submit`}
          fullWidth
        />
      </View>
    );
  };

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  const wealthSummary = (
    <View
      testID="currency-wealth-summary"
      style={{
        backgroundColor: theme.colors.background,
        borderColor: theme.colors.border,
        borderWidth: theme.layout.hairline,
        borderRadius: theme.radius.md,
        borderCurve: "continuous",
        padding: theme.spacing.sm,
        flexDirection: stackWealth ? "column" : "row",
        gap: theme.spacing.sm,
      }}
    >
      {[
        {
          key: "purse",
          label: "Purse",
          value: formatCopperInDenomination(purseCopper, "gp"),
          testID: "wealth-purse-value",
          accent: false,
        },
        {
          key: "gear",
          label: "Gear",
          value: itemsReady
            ? formatCopperInDenomination(gearCopper, "gp")
            : "—",
          testID: "wealth-gear-value",
          accent: false,
        },
        {
          key: "net-worth",
          label: "Net worth",
          value: itemsReady
            ? formatCopperInDenomination(purseCopper + gearCopper, "gp")
            : "—",
          testID: "wealth-net-worth-value",
          accent: true,
        },
      ].map((cell) => (
        <View
          key={cell.key}
          style={{
            flex: stackWealth ? undefined : 1,
            minWidth: 0,
            gap: theme.spacing.xs,
          }}
        >
          <ThemedText
            variant="caption"
            numberOfLines={1}
            style={{
              textTransform: "uppercase",
              letterSpacing: 0.5,
              fontWeight: "600",
            }}
          >
            {cell.label}
          </ThemedText>
          <ThemedText
            variant="subhead"
            numberOfLines={1}
            adjustsFontSizeToFit={!stackWealth}
            minimumFontScale={0.75}
            testID={cell.testID}
            style={{
              fontWeight: "600",
              fontVariant: ["tabular-nums"],
              color: cell.accent ? theme.colors.accent : theme.colors.text,
            }}
          >
            {cell.value}
          </ThemedText>
        </View>
      ))}
    </View>
  );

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
          {formatPurseSummary(purse)}
        </ThemedText>
      </View>

      {wealthSummary}

      <View style={chipRow}>
        {MODE_OPTIONS.map((option) => {
          const selected = state.mode === option.id;
          return (
            <BadgeChip
              key={option.id}
              label={option.label}
              onPress={() => {
                Keyboard.dismiss();
                clearError();
                dispatch({ type: "SET_MODE", value: option.id });
              }}
              selected={selected}
              color={selected ? theme.colors.accent : theme.colors.border}
              testID={option.testID}
            />
          );
        })}
      </View>

      {state.mode !== "edit" ? renderTransactionPanel(state.mode) : null}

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
            style={sheetInputStyle(theme)}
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
