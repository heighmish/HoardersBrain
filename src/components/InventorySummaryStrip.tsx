import OverlineLabel from "@/components/Basic/OverlineLabel";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import EncumbranceRing from "@/components/inventory/EncumbranceRing";
import { layout, radius, spacing } from "@/constants/theme";
import type { Item, Storage } from "@/db/schema";
import { useCharacter } from "@/hooks/useCharacter";
import type { CharacterCurrencies } from "@/hooks/useCharacterCurrencies";
import { useLayout } from "@/hooks/useLayout";
import { useTheme } from "@/stores/ThemeContext";
import {
  formatCompactPurse,
  formatPurseSummary,
  purseToPrimary,
} from "@/utils/currency";
import {
  calculateEncumbranceFillRatio,
  calculateEncumbrancePercent,
  determineEncumbranceTone,
  formatWeight,
  sumCarriedWeight,
} from "@/utils/encumbrance";
import type { EncumbranceTone } from "@/utils/encumbrance";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

const TILE_PADDING = 12; // Compact tile inset between sm (8) and md (16)

// Spoken status words keep encumbrance meaning out of color alone.
const ENCUMBRANCE_STATUS_LABEL: Record<EncumbranceTone, string> = {
  success: "Normal",
  warning: "Encumbered",
  error: "Overloaded",
};

interface TileHeaderProps {
  label: string;
}

const TileHeader: React.FC<TileHeaderProps> = ({ label }) => {
  const theme = useTheme();
  return (
    <View style={styles.tileHeader}>
      <OverlineLabel style={{ flexShrink: 1 }}>{label}</OverlineLabel>
      <AntDesign
        name="right"
        size={theme.layout.icon.xs}
        color={theme.colors.textMuted}
      />
    </View>
  );
};

interface SummaryTileProps {
  label: string;
  accessibilityLabel: string;
  accessibilityValue?: React.ComponentProps<
    typeof Pressable
  >["accessibilityValue"];
  testID: string;
  onPress: () => void;
  stacked: boolean;
  children: ReactNode;
}

const SummaryTile: React.FC<SummaryTileProps> = ({
  label,
  accessibilityLabel,
  accessibilityValue,
  testID,
  onPress,
  stacked,
  children,
}) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          flex: stacked ? undefined : 1,
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          boxShadow: theme.shadows.card,
          opacity: pressed ? theme.opacity.pressed : 1,
        },
      ]}
    >
      <TileHeader label={label} />
      {children}
    </Pressable>
  );
};

interface InventorySummaryStripProps {
  characterId: number;
  currencies: CharacterCurrencies;
  items: readonly Item[];
  containers: readonly Storage[];
  encumbranceReady: boolean;
}

const InventorySummaryStrip: React.FC<InventorySummaryStripProps> = ({
  characterId,
  currencies,
  items,
  containers,
  encumbranceReady,
}) => {
  const theme = useTheme();
  const { shouldStack: stackTiles } = useLayout();
  const character = useCharacter(characterId);

  if (character.status === "error") {
    return (
      <View
        style={[styles.errorShell, { backgroundColor: theme.colors.surface }]}
      >
        <InlineError message="Failed to load character summary" />
      </View>
    );
  }

  if (character.status !== "ready" || !currencies.isReady) {
    return null;
  }

  const { system, purse } = currencies;
  const primaryValue = purseToPrimary(system, purse);
  const compactPurse = formatCompactPurse(system, purse);
  const currencyAccessibilityLabel = `Currency, ${primaryValue.toFixed(2)} ${system.primaryDenomination}, ${formatPurseSummary(system, purse)}`;

  const showEncumbrance = character.data.weight_tracking && encumbranceReady;
  const encumbrance = showEncumbrance
    ? (() => {
        const carried = sumCarriedWeight(items, containers);
        const max = character.data.max_encumbrance;
        const percent = calculateEncumbrancePercent(carried, max);
        const tone = determineEncumbranceTone(carried, max);
        return {
          carried,
          carriedFormatted: formatWeight(carried),
          max,
          percent,
          ratio: calculateEncumbranceFillRatio(carried, max),
          tone,
          statusLabel: ENCUMBRANCE_STATUS_LABEL[tone],
          color: theme.colors[tone],
        };
      })()
    : null;

  return (
    <View
      style={[styles.strip, { flexDirection: stackTiles ? "column" : "row" }]}
      testID="inventory-summary-strip"
    >
      <SummaryTile
        label="Currency"
        accessibilityLabel={currencyAccessibilityLabel}
        testID="currency-card"
        onPress={() => router.push("/UpdateCurrencySheet")}
        stacked={stackTiles}
      >
        <View style={styles.tileBody}>
          <View
            style={[
              styles.currencyAmountRow,
              { flexWrap: stackTiles ? "wrap" : "nowrap" },
            ]}
          >
            <ThemedText
              variant="headline"
              tabularNums
              numberOfLines={1}
              adjustsFontSizeToFit={!stackTiles}
              minimumFontScale={0.75}
              style={{ flexShrink: 1 }}
            >
              {primaryValue.toFixed(2)}
            </ThemedText>
            <ThemedText variant="caption" numberOfLines={1}>
              {system.primaryDenomination}
            </ThemedText>
          </View>
          <ThemedText
            variant="caption"
            tabularNums
            numberOfLines={stackTiles ? 2 : 1}
          >
            {compactPurse}
          </ThemedText>
        </View>
      </SummaryTile>

      {encumbrance !== null ? (
        <SummaryTile
          label="Encumbrance"
          accessibilityLabel={`Encumbrance, ${encumbrance.carriedFormatted} of ${encumbrance.max}, ${encumbrance.percent}% load, ${encumbrance.statusLabel}`}
          accessibilityValue={{
            min: 0,
            max: encumbrance.max,
            now: encumbrance.carried,
          }}
          testID="encumbrance-card"
          onPress={() => router.push("/CharacterSettings")}
          stacked={stackTiles}
        >
          <View style={styles.encumbranceRow}>
            <View style={styles.encumbranceBody}>
              <View
                style={[
                  styles.encumbranceAmountRow,
                  { flexWrap: stackTiles ? "wrap" : "nowrap" },
                ]}
              >
                <ThemedText
                  variant="headline"
                  tabularNums
                  numberOfLines={1}
                  adjustsFontSizeToFit={!stackTiles}
                  minimumFontScale={0.75}
                  style={{ flexShrink: 1 }}
                >
                  {encumbrance.carriedFormatted}
                </ThemedText>
                <ThemedText
                  variant="caption"
                  tabularNums
                  numberOfLines={1}
                  style={{ flexShrink: 1 }}
                >
                  /{encumbrance.max}
                </ThemedText>
              </View>
              <View style={styles.loadRow}>
                <View
                  accessible={false}
                  style={[
                    styles.statusDot,
                    { backgroundColor: encumbrance.color },
                  ]}
                />
                <ThemedText
                  variant="caption"
                  tabularNums
                  numberOfLines={1}
                  style={{ flexShrink: 1 }}
                >
                  {encumbrance.tone === "success"
                    ? `${encumbrance.percent}% load`
                    : `${encumbrance.percent}% load · ${encumbrance.statusLabel}`}
                </ThemedText>
              </View>
            </View>

            <EncumbranceRing
              ratio={encumbrance.ratio}
              color={encumbrance.color}
            />
          </View>
        </SummaryTile>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  errorShell: {
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  strip: {
    alignItems: "stretch",
    gap: spacing.sm,
  },
  tile: {
    borderWidth: layout.hairline,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    padding: TILE_PADDING,
    minHeight: layout.touchMin,
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  tileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  tileBody: {
    gap: spacing.xs,
  },
  currencyAmountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.xs,
  },
  encumbranceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  encumbranceBody: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  encumbranceAmountRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  loadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  statusDot: {
    width: 6, // Compact status dot beside load percentage
    height: 6,
    borderRadius: radius.full,
  },
});

export default InventorySummaryStrip;
