import { ChipRadioGroup } from "@/components/Basic/Badge";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { CoinDenomination, CurrencySystem } from "@/utils/currency";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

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
   * input over full-width unit buttons for spend/receive sheets.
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
  const theme = useTheme();
  const stacked = variant === "sheet";
  const denominations = system.definitions.map(
    (definition) => definition.abbreviation,
  );

  // A spend/receive sheet with one coin has nothing to choose; the draft
  // already holds that coin. Item value chips keep showing it.
  const hideUnitRow = variant === "sheet" && denominations.length === 1;

  const unitRow = stacked ? (
    <View style={styles.fullWidthUnits}>
      {denominations.map((unit) => {
        const selected = currency === unit;
        return (
          <Pressable
            key={`${testIdPrefix}-unit-${unit}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChangeCurrency(unit)}
            testID={`${testIdPrefix}-unit-${unit}`}
            style={({ pressed }) => [
              styles.unitButton,
              {
                backgroundColor: selected
                  ? theme.colors.accent
                  : theme.colors.surface,
                borderColor: selected
                  ? theme.colors.accent
                  : theme.colors.borderControl,
                opacity: pressed ? theme.opacity.pressed : 1,
              },
            ]}
          >
            <ThemedText
              variant="subhead"
              style={{
                color: selected
                  ? theme.colors.accentText
                  : theme.colors.textMuted,
              }}
            >
              {unit}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  ) : (
    <ChipRadioGroup
      options={denominations.map((unit) => ({ value: unit, label: unit }))}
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
    minWidth: 140,
  },
  amountInput: {
    fontVariant: ["tabular-nums"],
  },
  fullWidthUnits: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  unitButton: {
    flex: 1,
    minHeight: layout.touchMin,
    borderRadius: radius.md,
    borderWidth: layout.hairline,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
  },
});

export default CoinInput;
