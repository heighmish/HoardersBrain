import { BadgeChip } from "@/components/Basic/Badge";
import {
  DisclosureBody,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import PursePreview from "@/components/PursePreview";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  CoinDenomination,
  CoinPurse,
  formatPurseSummary,
} from "@/utils/currency";
import { parseNonNegative } from "@/utils/numbers";
import { View } from "react-native";

export type AcquisitionChoice = "none" | "looted" | "found" | "bought";

export type AcquisitionState =
  | { kind: "none" }
  | { kind: "looted"; note: string }
  | { kind: "found"; note: string }
  | {
      kind: "bought";
      paidAmountText: string;
      paidCurrency: CoinDenomination;
      shouldDeductFromPurse: boolean;
      note: string;
    };

export type BoughtAcquisition = Extract<AcquisitionState, { kind: "bought" }>;

export const ACQUISITION_OPTIONS: readonly {
  id: AcquisitionChoice;
  label: string;
}[] = [
  { id: "none", label: "None" },
  { id: "looted", label: "Looted" },
  { id: "found", label: "Found" },
  { id: "bought", label: "Bought" },
];

export const selectAcquisitionChoice = (
  prev: AcquisitionState,
  choice: AcquisitionChoice,
  itemValue: { text: string; currency: CoinDenomination },
): AcquisitionState => {
  if (choice === prev.kind) {
    return prev;
  }
  if (choice === "none") {
    return { kind: "none" };
  }
  const note = prev.kind === "none" ? "" : prev.note;
  if (choice === "looted" || choice === "found") {
    return { kind: choice, note };
  }
  const trimmedValue = itemValue.text.trim();
  const hasValue = trimmedValue.length > 0;
  return {
    kind: "bought",
    paidAmountText: hasValue ? trimmedValue : "",
    paidCurrency: hasValue ? itemValue.currency : "gp",
    shouldDeductFromPurse: true,
    note,
  };
};

interface ItemAcquisitionSectionProps {
  state: AcquisitionState;
  purse: CoinPurse | null;
  onSelect: (choice: AcquisitionChoice) => void;
  onChangeNote: (note: string) => void;
  onPatchBought: (patch: Partial<Omit<BoughtAcquisition, "kind">>) => void;
}

const BoughtAcquisitionFields = ({
  state,
  purse,
  onChangeNote,
  onPatchBought,
}: {
  state: BoughtAcquisition;
  purse: CoinPurse | null;
  onChangeNote: (note: string) => void;
  onPatchBought: (patch: Partial<Omit<BoughtAcquisition, "kind">>) => void;
}) => {
  const theme = useTheme();
  const paidCopper = amountToCopper(
    parseNonNegative(state.paidAmountText),
    state.paidCurrency,
  );

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <CoinInput
        amountText={state.paidAmountText}
        onChangeAmountText={(paidAmountText) =>
          onPatchBought({ paidAmountText })
        }
        currency={state.paidCurrency}
        onChangeCurrency={(paidCurrency) => onPatchBought({ paidCurrency })}
        placeholder="Amount paid"
        testIdPrefix="item-paid"
      />
      {purse !== null ? (
        <ThemedText variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
          Purse: {formatPurseSummary(purse)}
        </ThemedText>
      ) : null}
      {paidCopper > 0 ? (
        <SwitchRow
          label="Deduct from purse"
          description="Turn off if another party member paid"
          value={state.shouldDeductFromPurse}
          onValueChange={(shouldDeductFromPurse) =>
            onPatchBought({ shouldDeductFromPurse })
          }
          paddingHorizontal={0}
          paddingVertical={0}
          switchAccessible={false}
          testID="item-deduct-purse-toggle"
        />
      ) : null}
      {state.shouldDeductFromPurse && purse !== null ? (
        <PursePreview
          purse={purse}
          direction="spend"
          amountText={state.paidAmountText}
          currency={state.paidCurrency}
          label="After purchase"
          onSkipPurse={() => onPatchBought({ shouldDeductFromPurse: false })}
          onUseAvailable={(paidAmountText, paidCurrency) =>
            onPatchBought({ paidAmountText, paidCurrency })
          }
        />
      ) : null}
      <Input
        placeholder="Note (optional)"
        value={state.note}
        onChangeText={onChangeNote}
        testID="item-acquisition-note-input"
      />
    </View>
  );
};

const ItemAcquisitionSection = ({
  state,
  purse,
  onSelect,
  onChangeNote,
  onPatchBought,
}: ItemAcquisitionSectionProps) => {
  const theme = useTheme();

  return (
    <DisclosureBody gap="sm">
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: theme.spacing.xs,
        }}
      >
        {ACQUISITION_OPTIONS.map((option) => (
          <BadgeChip
            key={`acquisition-${option.id}`}
            label={option.label}
            onPress={() => onSelect(option.id)}
            selected={state.kind === option.id}
            testID={`item-acquisition-${option.id}`}
          />
        ))}
      </View>

      {state.kind === "bought" ? (
        <BoughtAcquisitionFields
          state={state}
          purse={purse}
          onChangeNote={onChangeNote}
          onPatchBought={onPatchBought}
        />
      ) : null}

      {state.kind === "looted" || state.kind === "found" ? (
        <Input
          placeholder="Source (optional)"
          value={state.note}
          onChangeText={onChangeNote}
          testID="item-acquisition-note-input"
        />
      ) : null}
    </DisclosureBody>
  );
};

export default ItemAcquisitionSection;
