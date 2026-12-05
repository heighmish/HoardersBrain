import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToBase,
  CoinDenomination,
  CoinPurse,
  creditPurse,
  CurrencySystem,
  deductFromPurse,
  formatPurseSummary,
} from "@/utils/currency";
import { formatDecimal, parseNonNegative } from "@/utils/numbers";
import React from "react";
import { View } from "react-native";

interface PursePreviewProps {
  purse: CoinPurse;
  direction: "spend" | "receive";
  amountText: string;
  currency: CoinDenomination;
  system: CurrencySystem;
  label: string;
  onUseAvailable?: (amountText: string, currency: CoinDenomination) => void;
  onSkipPurse?: () => void;
}

const PursePreview: React.FC<PursePreviewProps> = ({
  purse,
  direction,
  amountText,
  currency,
  system,
  label,
  onUseAvailable,
  onSkipPurse,
}) => {
  const theme = useTheme();

  const parsedAmount = parseNonNegative(amountText);
  const base = amountToBase(system, parsedAmount, currency);

  if (base <= 0) {
    return null;
  }

  const renderSummary = (nextPurse: CoinPurse) => (
    <ThemedText variant="caption" tabularNums>
      {label}: {formatPurseSummary(system, nextPurse)}
    </ThemedText>
  );

  if (direction === "receive") {
    return renderSummary(creditPurse(system, purse, parsedAmount, currency));
  }

  const deduction = deductFromPurse(system, purse, parsedAmount, currency);

  if (deduction.status !== "insufficient") {
    return renderSummary(deduction.nextPurse);
  }

  const skipPurse = onSkipPurse;
  const useAvailable = onUseAvailable;
  const showUseAvailable = useAvailable !== undefined && deduction.available > 0;

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <ThemedText
        variant="caption"
        tabularNums
        accessibilityLiveRegion="polite"
        style={{ color: theme.colors.warning }}
      >
        Exceeds purse ({
          deduction.exchangeable
            ? deduction.available.toFixed(2)
            : String(deduction.available)
        }{" "}
        {deduction.denomination} available)
        {skipPurse !== undefined ? " — purse will not be changed" : ""}
      </ThemedText>
      {skipPurse !== undefined || showUseAvailable ? (
        <ChipGroup>
          {skipPurse !== undefined ? (
            <BadgeChip
              label="Don't deduct"
              onPress={skipPurse}
              filled={false}
              color={theme.colors.accent}
            />
          ) : null}
          {showUseAvailable ? (
            <BadgeChip
              label="Use available"
              onPress={() =>
                useAvailable(
                  formatDecimal(deduction.available),
                  deduction.denomination,
                )
              }
              filled={false}
              color={theme.colors.accent}
            />
          ) : null}
        </ChipGroup>
      ) : null}
    </View>
  );
};

export default PursePreview;
