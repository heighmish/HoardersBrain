import OverlineLabel from "@/components/Basic/OverlineLabel";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import { formatBaseInPrimary, type CurrencySystem } from "@/utils/currency";
import React from "react";
import { StyleSheet, View } from "react-native";

interface WealthSummaryCardProps {
  purseBase: number;
  gearBase: number;
  itemsReady: boolean;
  system: CurrencySystem;
}

const WealthSummaryCard: React.FC<WealthSummaryCardProps> = ({
  purseBase,
  gearBase,
  itemsReady,
  system,
}) => {
  const theme = useTheme();
  const { shouldStack: stackWealth } = useLayout();

  const cells = [
    {
      key: "purse",
      label: "Purse",
      value: formatBaseInPrimary(system, purseBase),
      testID: "wealth-purse-value",
      accent: false,
    },
    {
      key: "gear",
      label: "Gear",
      value: itemsReady ? formatBaseInPrimary(system, gearBase) : "—",
      testID: "wealth-gear-value",
      accent: false,
    },
    {
      key: "net-worth",
      label: "Net worth",
      value: itemsReady ? formatBaseInPrimary(system, purseBase + gearBase) : "—",
      testID: "wealth-net-worth-value",
      accent: true,
    },
  ];

  return (
    <View
      testID="currency-wealth-summary"
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.background,
          borderColor: theme.colors.border,
          flexDirection: stackWealth ? "column" : "row",
        },
      ]}
    >
      {cells.map((cell) => (
        <View
          key={cell.key}
          style={[styles.cell, stackWealth ? undefined : styles.cellFlex]}
        >
          <OverlineLabel>{cell.label}</OverlineLabel>
          <ThemedText
            variant="subhead"
            tabularNums
            numberOfLines={1}
            adjustsFontSizeToFit={!stackWealth}
            minimumFontScale={0.75}
            testID={cell.testID}
            style={[
              styles.value,
              {
                color: cell.accent ? theme.colors.accent : theme.colors.text,
              },
            ]}
          >
            {cell.value}
          </ThemedText>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: layout.hairline,
    borderRadius: radius.md,
    borderCurve: "continuous",
    padding: spacing.sm,
    gap: spacing.sm,
  },
  cell: {
    minWidth: 0,
    gap: spacing.xs,
  },
  cellFlex: {
    flex: 1,
  },
  value: {
    fontWeight: "600",
  },
});

export default WealthSummaryCard;
