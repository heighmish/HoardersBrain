import { SectionLabel } from "@/components/Basic/DisclosureSection";
import NumericInput from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import { stepDecimalText, stepIntText } from "@/utils/numbers";
import { View } from "react-native";

interface ItemQuantityWeightRowProps {
  quantityText: string;
  onChangeQuantityText: (text: string) => void;
  weightText: string;
  onChangeWeightText: (text: string) => void;
  showQuantity?: boolean;
  showWeight: boolean;
  totalWeightLabel?: string;
}

/**
 * Two-column Quantity + Weight stepper row shared by the item detail and
 * create-item screens.
 */
const ItemQuantityWeightRow = ({
  quantityText,
  onChangeQuantityText,
  weightText,
  onChangeWeightText,
  showQuantity = true,
  showWeight,
  totalWeightLabel,
}: ItemQuantityWeightRowProps) => {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
      {showQuantity ? (
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <SectionLabel label="Quantity" />
          <NumericInput
            keyboardType="number-pad"
            value={quantityText}
            testID="item-quantity-input"
            onChangeText={onChangeQuantityText}
            buttonDecrement={() =>
              onChangeQuantityText(stepIntText(quantityText, -1, { min: 1 }))
            }
            buttonIncrement={() =>
              onChangeQuantityText(stepIntText(quantityText, 1, { min: 1 }))
            }
          />
        </View>
      ) : null}
      {showWeight ? (
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <SectionLabel label="Weight" />
          <NumericInput
            value={weightText}
            testID="item-weight-input"
            onChangeText={onChangeWeightText}
            buttonDecrement={() =>
              onChangeWeightText(stepDecimalText(weightText, -0.5))
            }
            buttonIncrement={() =>
              onChangeWeightText(stepDecimalText(weightText, 0.5))
            }
          />
          {totalWeightLabel !== undefined ? (
            <ThemedText
              variant="caption"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {totalWeightLabel}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

export default ItemQuantityWeightRow;
