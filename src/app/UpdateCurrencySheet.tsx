import SheetContainer from "@/components/Basic/SheetContainer";
import { ChipRadioGroup } from "@/components/Basic/Badge";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import CurrencyTransactionPanel from "@/components/currency/CurrencyTransactionPanel";
import EditPurseGrid from "@/components/currency/EditPurseGrid";
import WealthSummaryCard from "@/components/currency/WealthSummaryCard";
import {
  MODE_OPTIONS,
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
import { useCharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useCharacterGearValue } from "@/hooks/useCharacterGearValue";
import { useCurrencySheetState } from "@/hooks/useCurrencySheetState";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import {
  type CoinDenomination,
  type CoinPurse,
  type CurrencySystem,
  formatPurseSummary,
  purseToBase,
} from "@/utils/currency";
import type { NonNegativeInt } from "@/utils/numbers";
import { parseNonNegative, parseNonNegativeInt } from "@/utils/numbers";
import { router } from "expo-router";
import React from "react";
import { Keyboard } from "react-native";

const MODE_CHIP_OPTIONS = MODE_OPTIONS.map((option) => ({
  value: option.id,
  label: option.label,
  testID: option.testID,
}));

const UpdateCurrencySheet = () => {
  const character = useSelectedCharacter();
  const characterQuery = useCharacter(character.id);
  const currencies = useCharacterCurrencies(character.id);
  const gear = useCharacterGearValue(character.id, currencies);

  if (characterQuery.status === "error" || currencies.error !== undefined) {
    return (
      <SheetContainer title="Currency" onClose={() => router.dismiss()}>
        <ThemedText variant="body">
          Failed to load currency information
        </ThemedText>
      </SheetContainer>
    );
  }

  if (characterQuery.status !== "ready" || !currencies.isReady) return null;

  return (
    <CurrencyForm
      key={character.id}
      characterId={character.id}
      purse={currencies.purse}
      system={currencies.system}
      gearBase={gear.gearBase}
      itemsReady={gear.isReady}
    />
  );
};

interface CurrencyFormProps {
  characterId: number;
  purse: CoinPurse;
  system: CurrencySystem;
  gearBase: number;
  itemsReady: boolean;
}

const CurrencyForm: React.FC<CurrencyFormProps> = ({
  characterId,
  purse,
  system,
  gearBase,
  itemsReady,
}) => {
  const db = useDatabase();
  const [state, dispatch] = useCurrencySheetState({ purse, system });
  const { submitting, error, run, clearError } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const purseBase = purseToBase(system, purse);
  const editedPurse: Record<CoinDenomination, NonNegativeInt> = {};
  for (const { abbreviation } of system.definitions) {
    editedPurse[abbreviation] = parseNonNegativeInt(
      state.editDraft[abbreviation] ?? "",
    );
  }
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

  return (
    <SheetContainer
      title="Currency"
      subtitle={formatPurseSummary(system, purse)}
      onClose={() => router.dismiss()}
    >
      <WealthSummaryCard
        purseBase={purseBase}
        gearBase={gearBase}
        itemsReady={itemsReady}
        system={system}
      />

      <ChipRadioGroup
        options={MODE_CHIP_OPTIONS}
        value={mode}
        onChange={(next) => {
          Keyboard.dismiss();
          clearError();
          dispatch({ type: "SET_MODE", value: next });
        }}
        accessibilityLabel="Currency mode"
      />

      {mode === "edit" ? (
        <EditPurseGrid
          purse={purse}
          editedPurse={editedPurse}
          system={system}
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
          system={system}
          submitting={submitting}
          onChangeDraft={(patch) =>
            dispatch({ type: "SET_TRANSACTION", direction: mode, patch })
          }
          onSubmit={() => submitTransaction(mode)}
        />
      )}

      <InlineError message={error} />
    </SheetContainer>
  );
};

export default UpdateCurrencySheet;
