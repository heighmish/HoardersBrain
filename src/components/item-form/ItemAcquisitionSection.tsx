import { ChipRadioGroup } from "@/components/Basic/Badge";
import { SwitchRow } from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import PursePreview from "@/components/PursePreview";
import { spacing } from "@/constants/theme";
import {
  ACQUISITION_OPTIONS,
  type AcquisitionChoice,
  type AcquisitionState,
  type BoughtAcquisition,
  selectAcquisitionChoice,
} from "@/utils/acquisition";
import {
  amountToBase,
  CoinDenomination,
  CoinPurse,
  CurrencySystem,
  formatPurseSummary,
} from "@/utils/currency";
import { parseNonNegative } from "@/utils/numbers";
import { View } from "react-native";

interface BoughtAcquisitionFieldsProps {
  state: BoughtAcquisition;
  purse: CoinPurse;
  system: CurrencySystem;
  onPatch: (patch: Partial<Omit<BoughtAcquisition, "kind">>) => void;
}

const BoughtAcquisitionFields = ({
  state,
  purse,
  system,
  onPatch,
}: BoughtAcquisitionFieldsProps) => {
  const paidBase = amountToBase(
    system,
    parseNonNegative(state.paidAmountText),
    state.paidCurrency,
  );

  return (
    <View style={{ gap: spacing.sm }}>
      <CoinInput
        amountText={state.paidAmountText}
        onChangeAmountText={(paidAmountText) => onPatch({ paidAmountText })}
        currency={state.paidCurrency}
        onChangeCurrency={(paidCurrency) => onPatch({ paidCurrency })}
        system={system}
        placeholder="Amount paid"
        testIdPrefix="item-paid"
        inputVariant="inset"
      />
      <ThemedText variant="caption" tabularNums>
        Purse: {formatPurseSummary(system, purse)}
      </ThemedText>
      {paidBase > 0 ? (
        <SwitchRow
          label="Deduct from purse"
          description="Turn off if another party member paid"
          value={state.shouldDeductFromPurse}
          onValueChange={(shouldDeductFromPurse) =>
            onPatch({ shouldDeductFromPurse })
          }
          flush
          testID="item-deduct-purse-toggle"
        />
      ) : null}
      {state.shouldDeductFromPurse ? (
        <PursePreview
          purse={purse}
          direction="spend"
          amountText={state.paidAmountText}
          currency={state.paidCurrency}
          system={system}
          label="After purchase"
          onSkipPurse={() => onPatch({ shouldDeductFromPurse: false })}
          onUseAvailable={(paidAmountText, paidCurrency) =>
            onPatch({ paidAmountText, paidCurrency })
          }
        />
      ) : null}
    </View>
  );
};

interface ItemAcquisitionSectionProps {
  state: AcquisitionState;
  onChange: (state: AcquisitionState) => void;
  itemValue: { text: string; currency: CoinDenomination };
  purse: CoinPurse;
  system: CurrencySystem;
}

const ItemAcquisitionSection = ({
  state,
  onChange,
  itemValue,
  purse,
  system,
}: ItemAcquisitionSectionProps) => {
  const selectChoice = (choice: AcquisitionChoice) =>
    onChange(
      selectAcquisitionChoice(
        state,
        choice,
        itemValue,
        system.primaryDenomination,
      ),
    );

  const changeNote = (note: string) => {
    if (state.kind !== "none") {
      onChange({ ...state, note });
    }
  };

  const patchBought = (patch: Partial<Omit<BoughtAcquisition, "kind">>) => {
    if (state.kind === "bought") {
      onChange({ ...state, ...patch });
    }
  };

  return (
    <>
      <ChipRadioGroup
        options={ACQUISITION_OPTIONS.map((option) => ({
          value: option.id,
          label: option.label,
        }))}
        value={state.kind}
        onChange={selectChoice}
        testIdPrefix="item-acquisition"
      />

      {state.kind === "bought" ? (
        <BoughtAcquisitionFields
          state={state}
          purse={purse}
          system={system}
          onPatch={patchBought}
        />
      ) : null}

      {state.kind !== "none" ? (
        <Input
          variant="inset"
          placeholder={
            state.kind === "bought" ? "Note (optional)" : "Source (optional)"
          }
          value={state.note}
          onChangeText={changeNote}
          testID="item-acquisition-note-input"
        />
      ) : null}
    </>
  );
};

export default ItemAcquisitionSection;
