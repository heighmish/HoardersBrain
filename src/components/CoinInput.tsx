import { BadgeChip } from "@/components/Basic/Badge";
import Input from "@/components/Basic/Input";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import { COIN_DENOMINATIONS, CoinDenomination } from "@/utils/currency";
import React from "react";
import { View } from "react-native";

interface CoinInputProps {
  amountText: string;
  onChangeAmountText: (value: string) => void;
  currency: CoinDenomination;
  onChangeCurrency: (value: CoinDenomination) => void;
  placeholder?: string;
  testIdPrefix: string;
}

const CoinInput: React.FC<CoinInputProps> = ({
  amountText,
  onChangeAmountText,
  currency,
  onChangeCurrency,
  placeholder,
  testIdPrefix,
}) => {
  const theme = useTheme();
  const { isLargeText, isCompactWidth } = useLayout();
  const stackField = isLargeText || isCompactWidth;

  return (
    <View
      style={
        stackField
          ? { gap: theme.spacing.sm }
          : {
              flexDirection: "row",
              gap: theme.spacing.sm,
              alignItems: "center",
            }
      }
    >
      <View style={stackField ? undefined : { flex: 1 }}>
        <Input
          keyboardType="decimal-pad"
          placeholder={placeholder ?? "Amount"}
          value={amountText}
          onChangeText={onChangeAmountText}
          testID={`${testIdPrefix}-amount-input`}
        />
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: theme.spacing.xs,
        }}
      >
        {COIN_DENOMINATIONS.map((unit) => {
          const selected = currency === unit;
          return (
            <BadgeChip
              key={`${testIdPrefix}-unit-${unit}`}
              label={unit}
              onPress={() => onChangeCurrency(unit)}
              selected={selected}
              color={selected ? theme.colors.accent : theme.colors.border}
              testID={`${testIdPrefix}-unit-${unit}`}
            />
          );
        })}
      </View>
    </View>
  );
};

export default CoinInput;
