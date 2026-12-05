import Button from "@/components/Basic/Button";
import Input from "@/components/Basic/Input";
import CoinInput from "@/components/CoinInput";
import PursePreview from "@/components/PursePreview";
import {
  type CoinTxDraft,
  type TransactionDirection,
  TRANSACTION_COPY,
} from "@/constants/currencySheet";
import { spacing } from "@/constants/theme";
import {
  amountToBase,
  type CoinDenomination,
  type CoinPurse,
  type CurrencySystem,
  deductFromPurse,
  formatBaseInDenomination,
} from "@/utils/currency";
import { parseNonNegative } from "@/utils/numbers";
import React from "react";
import { View } from "react-native";

interface CurrencyTransactionPanelProps {
  direction: TransactionDirection;
  draft: CoinTxDraft;
  purse: CoinPurse;
  system: CurrencySystem;
  submitting: boolean;
  onChangeDraft: (patch: Partial<CoinTxDraft>) => void;
  onSubmit: () => void;
}

const CurrencyTransactionPanel: React.FC<CurrencyTransactionPanelProps> = ({
  direction,
  draft,
  purse,
  system,
  submitting,
  onChangeDraft,
  onSubmit,
}) => {
  const copy = TRANSACTION_COPY[direction];
  const parsedAmount = parseNonNegative(draft.amountText);
  const base = amountToBase(system, parsedAmount, draft.currency);
  const insufficient =
    direction === "spend" &&
    base > 0 &&
    deductFromPurse(system, purse, parsedAmount, draft.currency).status ===
      "insufficient";

  const onChangeCurrency = (currency: CoinDenomination) =>
    onChangeDraft({ currency });

  return (
    <View style={{ gap: spacing.md }}>
      <CoinInput
        amountText={draft.amountText}
        onChangeAmountText={(amountText) => onChangeDraft({ amountText })}
        currency={draft.currency}
        onChangeCurrency={onChangeCurrency}
        system={system}
        testIdPrefix={`currency-${direction}`}
        layout="stacked"
        fullWidthUnits
        inputVariant="inset"
      />
      <PursePreview
        purse={purse}
        direction={direction}
        amountText={draft.amountText}
        currency={draft.currency}
        system={system}
        label={copy.previewLabel}
        onUseAvailable={
          direction === "spend"
            ? (amountText, currency) => onChangeDraft({ amountText, currency })
            : undefined
        }
      />
      <Input
        variant="inset"
        returnKeyType="done"
        placeholder={copy.notePlaceholder}
        value={draft.note}
        onChangeText={(note) => onChangeDraft({ note })}
        testID={`currency-${direction}-note-input`}
      />
      <Button
        title={
          base > 0
            ? `${copy.actionVerb} ${formatBaseInDenomination(
                system,
                base,
                draft.currency,
              )}`
            : copy.actionVerb
        }
        onPress={onSubmit}
        loading={submitting}
        disabled={submitting || base <= 0 || insufficient}
        testID={`currency-${direction}-submit`}
        fullWidth
      />
    </View>
  );
};

export default CurrencyTransactionPanel;
