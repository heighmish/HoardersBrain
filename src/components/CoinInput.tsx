import { BadgeChip } from "@/components/Basic/Badge";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import { COIN_DENOMINATIONS, CoinDenomination } from "@/utils/currency";
import React from "react";
import { Pressable, StyleProp, TextStyle, View } from "react-native";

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
  layout = "auto",
  inputStyle,
  fullWidthUnits = false,
}) => {
  const theme = useTheme();
  const { isLargeText, isCompactWidth } = useLayout();
  const stackField = layout === "stacked" || isLargeText || isCompactWidth;

  const unitRow = fullWidthUnits ? (
    <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
      {COIN_DENOMINATIONS.map((unit) => {
        const selected = currency === unit;
        return (
          <Pressable
            key={`${testIdPrefix}-unit-${unit}`}
            onPress={() => onChangeCurrency(unit)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            testID={`${testIdPrefix}-unit-${unit}`}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: theme.layout.touchMin,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: theme.radius.md,
              borderCurve: "continuous",
              borderWidth: theme.layout.hairline,
              backgroundColor: selected
                ? theme.colors.accent
                : theme.colors.background,
              borderColor: selected ? theme.colors.accent : theme.colors.border,
              opacity: pressed ? theme.opacity.pressed : 1,
            })}
          >
            <ThemedText
              variant="subhead"
              style={{
                fontWeight: "600",
                color: selected ? theme.colors.accentText : theme.colors.text,
              }}
            >
              {unit}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  ) : (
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
  );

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
          style={inputStyle}
        />
      </View>
      {unitRow}
    </View>
  );
};

export default CoinInput;
