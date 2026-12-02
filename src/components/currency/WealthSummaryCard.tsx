import OverlineLabel from "@/components/Basic/OverlineLabel";
import ThemedText from "@/components/Basic/ThemedText";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import { formatCopperInDenomination } from "@/utils/currency";
import React from "react";
import { View } from "react-native";

interface WealthSummaryCardProps {
  purseCopper: number;
  gearCopper: number;
  itemsReady: boolean;
}

const WealthSummaryCard: React.FC<WealthSummaryCardProps> = ({
  purseCopper,
  gearCopper,
  itemsReady,
}) => {
  const theme = useTheme();
  const { isCompactWidth, isLargeText, fontScale } = useLayout();
  const stackWealth = isLargeText || (isCompactWidth && fontScale > 1.1);

  const cells = [
    {
      key: "purse",
      label: "Purse",
      value: formatCopperInDenomination(purseCopper, "gp"),
      testID: "wealth-purse-value",
      accent: false,
    },
    {
      key: "gear",
      label: "Gear",
      value: itemsReady ? formatCopperInDenomination(gearCopper, "gp") : "—",
      testID: "wealth-gear-value",
      accent: false,
    },
    {
      key: "net-worth",
      label: "Net worth",
      value: itemsReady
        ? formatCopperInDenomination(purseCopper + gearCopper, "gp")
        : "—",
      testID: "wealth-net-worth-value",
      accent: true,
    },
  ];

  return (
    <View
      testID="currency-wealth-summary"
      style={{
        backgroundColor: theme.colors.background,
        borderColor: theme.colors.border,
        borderWidth: theme.layout.hairline,
        borderRadius: theme.radius.md,
        borderCurve: "continuous",
        padding: theme.spacing.sm,
        flexDirection: stackWealth ? "column" : "row",
        gap: theme.spacing.sm,
      }}
    >
      {cells.map((cell) => (
        <View
          key={cell.key}
          style={{
            flex: stackWealth ? undefined : 1,
            minWidth: 0,
            gap: theme.spacing.xs,
          }}
        >
          <OverlineLabel>{cell.label}</OverlineLabel>
          <ThemedText
            variant="subhead"
            numberOfLines={1}
            adjustsFontSizeToFit={!stackWealth}
            minimumFontScale={0.75}
            testID={cell.testID}
            style={{
              fontWeight: "600",
              fontVariant: ["tabular-nums"],
              color: cell.accent ? theme.colors.accent : theme.colors.text,
            }}
          >
            {cell.value}
          </ThemedText>
        </View>
      ))}
    </View>
  );
};

export default WealthSummaryCard;
