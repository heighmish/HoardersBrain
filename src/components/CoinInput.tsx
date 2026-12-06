import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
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
  /** `stacked` forces amount-over-denominations; `auto` follows text/width. */
  layout?: "auto" | "stacked";
  /** Input surface variant (`inset` for fields placed on surface-colored sheets). */
  inputVariant?: "default" | "inset";
  /** Equal-width denomination row instead of hugging wrap chips. */
  fullWidthUnits?: boolean;
}

const CoinInput: React.FC<CoinInputProps> = ({
  amountText,
  onChangeAmountText,
  currency,
  onChangeCurrency,
  system,
  placeholder,
  testIdPrefix,
  layout: layoutMode = "auto",
  inputVariant = "default",
  fullWidthUnits = false,
}) => {
  const theme = useTheme();
  const stacked = layoutMode === "stacked";
  const denominations = system.definitions.map(
    (definition) => definition.abbreviation,
  );

  // A spend/receive sheet with one coin has nothing to choose; the draft
  // already holds that coin. Item value chips keep showing it.
  const hideUnitRow = fullWidthUnits && denominations.length === 1;

  const unitRow = fullWidthUnits ? (
    <View style={[styles.fullWidthUnits, !stacked && styles.unitsInline]}>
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
    <ChipGroup>
      {denominations.map((unit) => (
        <BadgeChip
          key={`${testIdPrefix}-unit-${unit}`}
          label={unit}
          onPress={() => onChangeCurrency(unit)}
          selected={currency === unit}
          testID={`${testIdPrefix}-unit-${unit}`}
        />
      ))}
    </ChipGroup>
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
  unitsInline: {
    flexGrow: 1,
    flexShrink: 1,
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
