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

export interface AcquisitionDraft {
  kind: AcquisitionChoice;
  paidAmountText: string;
  paidCurrency: CoinDenomination;
  shouldDeductFromPurse: boolean;
  note: string;
}

export const ACQUISITION_OPTIONS: readonly {
  id: AcquisitionChoice;
  label: string;
}[] = [
  { id: "none", label: "None" },
  { id: "looted", label: "Looted" },
  { id: "found", label: "Found" },
  { id: "bought", label: "Bought" },
];

interface ItemAcquisitionSectionProps {
  draft: AcquisitionDraft;
  purse: CoinPurse | null;
  onSelect: (choice: AcquisitionChoice) => void;
  onPatch: (patch: Partial<AcquisitionDraft>) => void;
}

const ItemAcquisitionSection = ({
  draft,
  purse,
  onSelect,
  onPatch,
}: ItemAcquisitionSectionProps) => {
  const theme = useTheme();
  const paidCopper = amountToCopper(
    parseNonNegative(draft.paidAmountText),
    draft.paidCurrency,
  );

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
            selected={draft.kind === option.id}
            testID={`item-acquisition-${option.id}`}
          />
        ))}
      </View>

      {draft.kind === "bought" ? (
        <View style={{ gap: theme.spacing.sm }}>
          <CoinInput
            amountText={draft.paidAmountText}
            onChangeAmountText={(paidAmountText) => onPatch({ paidAmountText })}
            currency={draft.paidCurrency}
            onChangeCurrency={(paidCurrency) => onPatch({ paidCurrency })}
            placeholder="Amount paid"
            testIdPrefix="item-paid"
          />
          {purse !== null ? (
            <ThemedText
              variant="caption"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              Purse: {formatPurseSummary(purse)}
            </ThemedText>
          ) : null}
          {paidCopper > 0 ? (
            <SwitchRow
              label="Deduct from purse"
              description="Turn off if another party member paid"
              value={draft.shouldDeductFromPurse}
              onValueChange={(shouldDeductFromPurse) =>
                onPatch({ shouldDeductFromPurse })
              }
              paddingHorizontal={0}
              paddingVertical={0}
              switchAccessible={false}
              testID="item-deduct-purse-toggle"
            />
          ) : null}
          {draft.shouldDeductFromPurse && purse !== null ? (
            <PursePreview
              purse={purse}
              direction="spend"
              amountText={draft.paidAmountText}
              currency={draft.paidCurrency}
              label="After purchase"
              onSkipPurse={() => onPatch({ shouldDeductFromPurse: false })}
              onUseAvailable={(paidAmountText, paidCurrency) =>
                onPatch({ paidAmountText, paidCurrency })
              }
            />
          ) : null}
          <Input
            placeholder="Note (optional)"
            value={draft.note}
            onChangeText={(note) => onPatch({ note })}
            testID="item-acquisition-note-input"
          />
        </View>
      ) : null}

      {draft.kind === "looted" || draft.kind === "found" ? (
        <Input
          placeholder="Source (optional)"
          value={draft.note}
          onChangeText={(note) => onPatch({ note })}
          testID="item-acquisition-note-input"
        />
      ) : null}
    </DisclosureBody>
  );
};

export default ItemAcquisitionSection;
