import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import { COIN_DENOMINATIONS, CoinDenomination } from "@/utils/currency";
import React from "react";
import {
  Pressable,
  StyleProp,
  StyleSheet,
  TextStyle,
  View,
} from "react-native";

interface CoinInputProps {
  amountText: string;
  onChangeAmountText: (value: string) => void;
  currency: CoinDenomination;
  onChangeCurrency: (value: CoinDenomination) => void;
  placeholder?: string;
  testIdPrefix: string;
  /** `stacked` forces amount-over-denominations; `auto` follows text/width. */
  layout?: "auto" | "stacked";
  /** Merged onto the amount Input last, for sheet surfaces that recolor fields. */
  inputStyle?: StyleProp<TextStyle>;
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
  placeholder,
  testIdPrefix,
  layout: layoutMode = "auto",
  inputStyle,
  inputVariant = "default",
  fullWidthUnits = false,
}) => {
  const theme = useTheme();
  const stacked = layoutMode === "stacked";

  const unitRow = fullWidthUnits ? (
    <View style={[styles.fullWidthUnits, !stacked && styles.unitsInline]}>
      {COIN_DENOMINATIONS.map((unit) => {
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
      {COIN_DENOMINATIONS.map((unit) => (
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
          style={[styles.amountInput, inputStyle]}
        />
      </View>
      {unitRow}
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
