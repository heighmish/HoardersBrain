import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import ThemedText from "@/components/Basic/ThemedText";
import { useTheme } from "@/stores/ThemeContext";
import {
  CoinDenomination,
  CoinPurse,
  CurrencySystem,
  formatPurseSummary,
  previewPurseChange,
} from "@/utils/currency";
import { formatDecimal } from "@/utils/numbers";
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

  const { preview } = previewPurseChange(
    system,
    purse,
    direction === "spend" ? "debit" : "credit",
    amountText,
    currency,
  );

  if (preview.status === "empty") {
    return null;
  }

  const renderSummary = (nextPurse: CoinPurse) => (
    <ThemedText variant="caption" tabularNums>
      {label}: {formatPurseSummary(system, nextPurse)}
    </ThemedText>
  );

  if (preview.status === "changed") {
    return renderSummary(preview.nextPurse);
  }

  const skipPurse = onSkipPurse;
  const useAvailable = onUseAvailable;
  const showUseAvailable = useAvailable !== undefined && preview.available > 0;

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <ThemedText
        variant="caption"
        tabularNums
        accessibilityLiveRegion="polite"
        style={{ color: theme.colors.warning }}
      >
        Exceeds purse (
        {preview.exchangeable
          ? preview.available.toFixed(2)
          : String(preview.available)}{" "}
        {preview.denomination} available)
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
                  formatDecimal(preview.available),
                  preview.denomination,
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
