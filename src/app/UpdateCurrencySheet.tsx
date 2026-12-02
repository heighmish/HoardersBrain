import ThemedText from "@/components/Basic/ThemedText";
import CurrencyModePicker from "@/components/currency/CurrencyModePicker";
import CurrencyTransactionPanel from "@/components/currency/CurrencyTransactionPanel";
import EditPurseGrid from "@/components/currency/EditPurseGrid";
import WealthSummaryCard from "@/components/currency/WealthSummaryCard";
import {
  type TransactionDirection,
  TRANSACTION_COPY,
} from "@/constants/currencySheet";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  receiveCharacterCurrency,
  spendCharacterCurrency,
  updateCharacterCurrency,
} from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterGearCopper } from "@/hooks/useCharacterGearCopper";
import {
  type CurrencySheetInitial,
  useCurrencySheetState,
} from "@/hooks/useCurrencySheetState";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  type CoinPurse,
  formatPurseSummary,
  purseToCopper,
} from "@/utils/currency";
import { parseNonNegative, parseNonNegativeInt } from "@/utils/numbers";
import { router } from "expo-router";
import React from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const UpdateCurrencySheet = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const character = useSelectedCharacter();
  const characterQuery = useCharacter(character.id);
  const gear = useCharacterGearCopper(character.id);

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

  if (characterQuery.status !== "ready") return null;

  return (
    <CurrencyForm
      key={character.id}
      initial={characterQuery.data}
      characterId={character.id}
      gearCopper={gear.gearCopper}
      itemsReady={gear.isReady}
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
  const insets = useSafeAreaInsets();
  const db = useDatabase();
  const [state, dispatch] = useCurrencySheetState(initial);
  const { submitting, error, run, clearError } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const purse: CoinPurse = initial;
  const purseCopper = purseToCopper(purse);
  const editedPurse = {
    platinum: parseNonNegativeInt(state.editDraft.pp),
    gold: parseNonNegativeInt(state.editDraft.gp),
    silver: parseNonNegativeInt(state.editDraft.sp),
    copper: parseNonNegativeInt(state.editDraft.cp),
  };
  const mode = state.mode;

  const submitTransaction = (direction: TransactionDirection) => {
    const draft = state[direction];
    const input = {
      amount: parseNonNegative(draft.amountText),
      denomination: draft.currency,
      note: draft.note,
    };
    const submit =
      direction === "spend" ? spendCharacterCurrency : receiveCharacterCurrency;
    run(async () => {
      await submit(db, characterId, input);
      router.back();
    }, TRANSACTION_COPY[direction].failureMessage);
  };

  const submitEdit = () => {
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

      <WealthSummaryCard
        purseCopper={purseCopper}
        gearCopper={gearCopper}
        itemsReady={itemsReady}
      />

      <CurrencyModePicker
        mode={mode}
        onSelect={(next) => {
          Keyboard.dismiss();
          clearError();
          dispatch({ type: "SET_MODE", value: next });
        }}
      />

      {mode === "edit" ? (
        <EditPurseGrid
          purse={purse}
          editedPurse={editedPurse}
          draft={state.editDraft}
          note={state.editNote}
          submitting={submitting}
          onChangeCoin={(currency, value) =>
            dispatch({ type: "SET_EDIT_COIN", currency, value })
          }
          onChangeNote={(value) => dispatch({ type: "SET_EDIT_NOTE", value })}
          onSubmit={submitEdit}
        />
      ) : (
        <CurrencyTransactionPanel
          direction={mode}
          draft={state[mode]}
          purse={purse}
          submitting={submitting}
          onChangeDraft={(patch) =>
            dispatch({ type: "SET_TRANSACTION", direction: mode, patch })
          }
          onSubmit={() => submitTransaction(mode)}
        />
      )}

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
