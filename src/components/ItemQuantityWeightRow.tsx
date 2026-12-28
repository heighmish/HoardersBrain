import Field from "@/components/Basic/Field";
import NumericInput from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import { useLayout } from "@/hooks/useLayout";
import { stepDecimalText, stepIntText } from "@/utils/numbers";
import { StyleSheet, View } from "react-native";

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
  const { shouldStack } = useLayout();
  const parsedQty = Number.parseInt(quantityText, 10);
  const qtyAtMin = Number.isFinite(parsedQty) && parsedQty <= 1;
  const parsedWeight = Number.parseFloat(weightText);
  const weightAtMin = Number.isFinite(parsedWeight) && parsedWeight <= 0;

  return (
    <View style={[styles.row, shouldStack && styles.rowStacked]}>
      {showQuantity ? (
        <View style={!shouldStack && styles.fieldGrow}>
          <Field label="Quantity">
            <NumericInput
              keyboardType="number-pad"
              label="Quantity"
              value={quantityText}
              testID="item-quantity-input"
              decrementDisabled={qtyAtMin}
              onChangeText={onChangeQuantityText}
              buttonDecrement={() =>
                onChangeQuantityText(stepIntText(quantityText, -1, { min: 1 }))
              }
              buttonIncrement={() =>
                onChangeQuantityText(stepIntText(quantityText, 1, { min: 1 }))
              }
            />
          </Field>
        </View>
      ) : null}
      {showWeight ? (
        <View style={[styles.field, !shouldStack && styles.fieldGrow]}>
          <Field label="Weight">
            <NumericInput
              label="Weight"
              value={weightText}
              testID="item-weight-input"
              decrementDisabled={weightAtMin}
              onChangeText={onChangeWeightText}
              buttonDecrement={() =>
                onChangeWeightText(stepDecimalText(weightText, -0.5))
              }
              buttonIncrement={() =>
                onChangeWeightText(stepDecimalText(weightText, 0.5))
              }
            />
          </Field>
          {totalWeightLabel !== undefined ? (
            <ThemedText variant="footnote" tabularNums>
              {totalWeightLabel}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  rowStacked: {
    flexDirection: "column",
  },
  field: {
    gap: spacing.xs,
  },
  fieldGrow: {
    flex: 1,
  },
});

export default ItemQuantityWeightRow;
