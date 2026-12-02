import Button from "@/components/Basic/Button";
import Input from "@/components/Basic/Input";
import CoinInput from "@/components/CoinInput";
import PursePreview from "@/components/PursePreview";
import {
  type CoinTxDraft,
  type TransactionDirection,
  TRANSACTION_COPY,
  currencySheetInputStyle,
} from "@/constants/currencySheet";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  type CoinDenomination,
  type CoinPurse,
  deductFromPurse,
  formatCopperInDenomination,
} from "@/utils/currency";
import { parseNonNegative } from "@/utils/numbers";
import React from "react";
import { View } from "react-native";

interface CurrencyTransactionPanelProps {
  direction: TransactionDirection;
  draft: CoinTxDraft;
  purse: CoinPurse;
  submitting: boolean;
  onChangeDraft: (patch: Partial<CoinTxDraft>) => void;
  onSubmit: () => void;
}

const CurrencyTransactionPanel: React.FC<CurrencyTransactionPanelProps> = ({
  direction,
  draft,
  purse,
  submitting,
  onChangeDraft,
  onSubmit,
}) => {
  const theme = useTheme();
  const copy = TRANSACTION_COPY[direction];
  const parsedAmount = parseNonNegative(draft.amountText);
  const copper = amountToCopper(parsedAmount, draft.currency);
  const insufficient =
    direction === "spend" &&
    copper > 0 &&
    deductFromPurse(purse, parsedAmount, draft.currency).status ===
      "insufficient";

  const onChangeCurrency = (currency: CoinDenomination) =>
    onChangeDraft({ currency });

  return (
    <View style={{ gap: theme.spacing.md }}>
      <CoinInput
        amountText={draft.amountText}
        onChangeAmountText={(amountText) => onChangeDraft({ amountText })}
        currency={draft.currency}
        onChangeCurrency={onChangeCurrency}
        testIdPrefix={`currency-${direction}`}
        layout="stacked"
        fullWidthUnits
        inputStyle={[
          currencySheetInputStyle(theme),
          { fontVariant: ["tabular-nums"] },
        ]}
      />
      <PursePreview
        purse={purse}
        direction={direction}
        amountText={draft.amountText}
        currency={draft.currency}
        label={copy.previewLabel}
        onUseAvailable={
          direction === "spend"
            ? (amountText, currency) => onChangeDraft({ amountText, currency })
            : undefined
        }
      />
      <Input
        placeholder={copy.notePlaceholder}
        value={draft.note}
        onChangeText={(note) => onChangeDraft({ note })}
        testID={`currency-${direction}-note-input`}
        style={currencySheetInputStyle(theme)}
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
        onPress={onSubmit}
        loading={submitting}
        disabled={submitting || copper <= 0 || insufficient}
        testID={`currency-${direction}-submit`}
        fullWidth
      />
    </View>
  );
};

export default CurrencyTransactionPanel;
