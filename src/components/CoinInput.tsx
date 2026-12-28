import { ChipRadioGroup } from "@/components/Basic/Badge";
import Input from "@/components/Basic/Input";
import SegmentedControl from "@/components/Basic/SegmentedControl";
import { spacing } from "@/constants/theme";
import { CoinDenomination, CurrencySystem } from "@/utils/currency";
import React from "react";
import { StyleSheet, View } from "react-native";

interface CoinInputProps {
  amountText: string;
  onChangeAmountText: (value: string) => void;
  currency: CoinDenomination;
  onChangeCurrency: (value: CoinDenomination) => void;
  system: CurrencySystem;
  placeholder?: string;
  testIdPrefix: string;
  /**
   * `inline` wraps chips beside the input in item forms; `sheet` stacks the
   * input over a full-width segmented unit selector for spend/receive sheets.
   */
  variant?: "inline" | "sheet";
  /** Input surface variant (`inset` for fields placed on surface-colored sheets). */
  inputVariant?: "default" | "inset";
}

const CoinInput: React.FC<CoinInputProps> = ({
  amountText,
  onChangeAmountText,
  currency,
  onChangeCurrency,
  system,
  placeholder,
  testIdPrefix,
  variant = "inline",
  inputVariant = "default",
}) => {
  const stacked = variant === "sheet";
  const denominations = system.definitions.map(
    (definition) => definition.abbreviation,
  );

  // A spend/receive sheet with one coin has nothing to choose; the draft
  // already holds that coin. Item value chips keep showing it.
  const hideUnitRow = variant === "sheet" && denominations.length === 1;
  const unitOptions = denominations.map((unit) => ({
    value: unit,
    label: unit,
  }));

  const unitRow = stacked ? (
    <SegmentedControl
      options={unitOptions}
      value={currency}
      onChange={onChangeCurrency}
      accessibilityLabel="Currency unit"
      testIdPrefix={`${testIdPrefix}-unit`}
      variant={inputVariant}
    />
  ) : (
    <ChipRadioGroup
      options={unitOptions}
      value={currency}
      onChange={onChangeCurrency}
      testIdPrefix={`${testIdPrefix}-unit`}
    />
  );

  return (
    <View style={stacked ? styles.stacked : styles.auto}>
      <View style={stacked ? undefined : styles.amount}>
        <Input
          variant={inputVariant}
          keyboardType="decimal-pad"
          placeholder={placeholder ?? "Amount"}
          accessibilityLabel={placeholder ?? "Amount"}
          value={amountText}
          onChangeText={onChangeAmountText}
          testID={`${testIdPrefix}-amount-input`}
          style={styles.amountInput}
        />
      </View>
      {hideUnitRow ? null : unitRow}
    </View>
  );
};

const styles = StyleSheet.create({
  stacked: {
    gap: spacing.sm,
  },
  auto: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  amount: {
    flexGrow: 1,
    flexShrink: 1,
    // Off-grid floor keeps the numeric field usable beside currency chips.
    minWidth: 140,
  },
  amountInput: {
    fontVariant: ["tabular-nums"],
  },
});

export default CoinInput;
