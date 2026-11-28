import Badge from "@/components/Basic/Badge";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  CoinDenomination,
  CoinPurse,
  creditPurse,
  deductFromPurse,
  formatPurseSummary,
  purseToCopper,
} from "@/utils/currency";
import { formatDecimal, parseNonNegative } from "@/utils/numbers";
import React from "react";
import { Pressable, View } from "react-native";

export interface PursePreviewProps {
  purse: CoinPurse;
  direction: "spend" | "receive";
  amountText: string;
  currency: CoinDenomination;
  label: string;
  onUseAvailable?: (amountText: string, currency: CoinDenomination) => void;
  onSkipPurse?: () => void;
}

const PursePreview: React.FC<PursePreviewProps> = ({
  purse,
  direction,
  amountText,
  currency,
  label,
  onUseAvailable,
  onSkipPurse,
}) => {
  const theme = useTheme();

  const parsedAmount = parseNonNegative(amountText);
  const copper = amountToCopper(parsedAmount, currency);

  if (copper <= 0) {
    return null;
  }

  const renderSummary = (nextPurse: CoinPurse) => (
    <ThemedText variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
      {label}: {formatPurseSummary(nextPurse)}
    </ThemedText>
  );

  if (direction === "receive") {
    return renderSummary(creditPurse(purse, parsedAmount, currency));
  }

  const deduction = deductFromPurse(purse, parsedAmount, currency);

  if (deduction.status !== "insufficient") {
    return renderSummary(deduction.nextPurse);
  }

  const availableCopper = purseToCopper(purse);
  const skipPurse = onSkipPurse;
  const useAvailable = onUseAvailable;
  const showUseAvailable = useAvailable !== undefined && availableCopper > 0;

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <ThemedText
        variant="caption"
        style={{
          color: theme.colors.warning,
          fontVariant: ["tabular-nums"],
        }}
      >
        Exceeds purse ({deduction.availableGold.toFixed(2)} gp available)
        {skipPurse !== undefined ? " — purse will not be changed" : ""}
      </ThemedText>
      {skipPurse !== undefined || showUseAvailable ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: theme.spacing.xs,
          }}
        >
          {skipPurse !== undefined ? (
            <Pressable
              onPress={skipPurse}
              accessibilityRole="button"
              style={({ pressed }) => ({
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
            >
              <Badge
                text="Don't deduct"
                color={theme.colors.accent}
                filled={false}
              />
            </Pressable>
          ) : null}
          {showUseAvailable ? (
            <Pressable
              onPress={() =>
                useAvailable(formatDecimal(availableCopper / 100), "gp")
              }
              accessibilityRole="button"
              style={({ pressed }) => ({
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
            >
              <Badge
                text="Use available"
                color={theme.colors.accent}
                filled={false}
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

export default PursePreview;
