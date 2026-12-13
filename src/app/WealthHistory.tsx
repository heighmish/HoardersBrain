import { ChipRadioGroup } from "@/components/Basic/Badge";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import OverlineLabel from "@/components/Basic/OverlineLabel";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, radius, spacing } from "@/constants/theme";
import { useCharacterWealthHistory } from "@/hooks/useCharacterWealthHistory";
import { useLayout } from "@/hooks/useLayout";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import type { CurrencySystem } from "@/utils/currency";
import { formatCount } from "@/utils/text";
import {
  computeWealthHistory,
  formatLedgerUnitsInPrimary,
  WEALTH_CHART_MODE_OPTIONS,
  WEALTH_TIME_RANGE_OPTIONS,
  type SpendingCategorySummary,
  type WealthChartMode,
  type WealthDayBucket,
  type WealthHistorySummary,
  type WealthTimeRange,
} from "@/utils/wealthHistory";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

const CHART_BAR_HEIGHT = 120; // Off-grid fixed plot area height for bar columns
const MIN_BAR_HEIGHT = 6; // Keeps small non-zero values visible above baseline
const PURSE_BAR_WIDTH = 18; // Off-grid single-bar column width
const CASHFLOW_BAR_WIDTH = 10; // Off-grid paired-bar width
const CATEGORY_BAR_HEIGHT = 6; // Off-grid slim proportion track height
const LEGEND_DOT_SIZE = 10; // Off-grid legend indicator diameter
const BAR_COLUMN_MIN_WIDTH = 56; // Clears 44pt touch minimum and holds date label
const SELECTED_BORDER_WIDTH = 2; // Off-grid focus ring thickness for selected day

const formatSignedDelta = (
  system: CurrencySystem,
  units: number,
  signMode: "auto" | "positive" | "negative",
): string => {
  if (units === 0) {
    return formatLedgerUnitsInPrimary(system, 0);
  }
  const absFormatted = formatLedgerUnitsInPrimary(system, Math.abs(units));
  if (signMode === "positive") {
    return `+${absFormatted}`;
  }
  if (signMode === "negative") {
    return `-${absFormatted}`;
  }
  return units > 0 ? `+${absFormatted}` : `-${absFormatted}`;
};

const barHeightFor = (units: number, normalized: number): number =>
  units > 0
    ? Math.max(MIN_BAR_HEIGHT, Math.round(normalized * CHART_BAR_HEIGHT))
    : 0;

interface NetWorthCardProps {
  summary: WealthHistorySummary;
  system: CurrencySystem;
  shouldStack: boolean;
}

const NetWorthCard: React.FC<NetWorthCardProps> = ({
  summary,
  system,
  shouldStack,
}) => {
  const theme = useTheme();
  const earnedText = formatSignedDelta(
    system,
    summary.periodEarnedUnits,
    "positive",
  );
  const spentText = formatSignedDelta(
    system,
    summary.periodSpentUnits,
    "negative",
  );
  const netText = formatSignedDelta(system, summary.periodNetUnits, "auto");
  const netColor =
    summary.periodNetUnits > 0
      ? theme.colors.success
      : summary.periodNetUnits < 0
        ? theme.colors.error
        : theme.colors.text;

  return (
    <DisclosureCard divided>
      <View style={styles.cardSection}>
        <View style={styles.metricBlock}>
          <OverlineLabel>Net worth</OverlineLabel>
          <ThemedText
            variant="title"
            tabularNums
            testID="wealth-history-net-worth"
            style={{ color: theme.colors.accent }}
          >
            {formatLedgerUnitsInPrimary(system, summary.currentNetWorthUnits)}
          </ThemedText>
        </View>

        <View
          style={[
            styles.metricRow,
            shouldStack ? styles.metricColumn : undefined,
          ]}
        >
          <View
            style={[
              styles.metricCell,
              shouldStack ? undefined : styles.metricCellFlex,
            ]}
          >
            <OverlineLabel>Purse</OverlineLabel>
            <ThemedText
              variant="headline"
              tabularNums
              testID="wealth-history-purse"
            >
              {formatLedgerUnitsInPrimary(system, summary.currentPurseUnits)}
            </ThemedText>
          </View>
          <View
            style={[
              styles.metricCell,
              shouldStack ? undefined : styles.metricCellFlex,
            ]}
          >
            <OverlineLabel>Gear</OverlineLabel>
            <ThemedText
              variant="headline"
              tabularNums
              testID="wealth-history-gear"
            >
              {formatLedgerUnitsInPrimary(system, summary.currentGearUnits)}
            </ThemedText>
          </View>
        </View>
      </View>

      <View style={styles.cardSection}>
        <View
          style={[
            styles.metricRow,
            shouldStack ? styles.metricColumn : undefined,
          ]}
        >
          <View
            style={[
              styles.metricCell,
              shouldStack ? undefined : styles.metricCellFlex,
            ]}
          >
            <OverlineLabel>Earned</OverlineLabel>
            <ThemedText
              variant="subhead"
              tabularNums
              testID="wealth-history-earned"
              style={[
                styles.flowValue,
                {
                  color:
                    summary.periodEarnedUnits > 0
                      ? theme.colors.success
                      : theme.colors.text,
                },
              ]}
            >
              {earnedText}
            </ThemedText>
          </View>

          <View
            style={[
              styles.metricCell,
              shouldStack ? undefined : styles.metricCellFlex,
            ]}
          >
            <OverlineLabel>Spent</OverlineLabel>
            <ThemedText
              variant="subhead"
              tabularNums
              testID="wealth-history-spent"
              style={[
                styles.flowValue,
                {
                  color:
                    summary.periodSpentUnits > 0
                      ? theme.colors.error
                      : theme.colors.text,
                },
              ]}
            >
              {spentText}
            </ThemedText>
          </View>

          <View
            style={[
              styles.metricCell,
              shouldStack ? undefined : styles.metricCellFlex,
            ]}
          >
            <OverlineLabel>Net</OverlineLabel>
            <ThemedText
              variant="subhead"
              tabularNums
              testID="wealth-history-net"
              style={[styles.flowValue, { color: netColor }]}
            >
              {netText}
            </ThemedText>
          </View>
        </View>
      </View>
    </DisclosureCard>
  );
};

interface TrendChartCardProps {
  buckets: readonly WealthDayBucket[];
  activeBucket: WealthDayBucket | null;
  chartMode: WealthChartMode;
  onChangeMode: (mode: WealthChartMode) => void;
  onSelectDay: (dayKey: string) => void;
  system: CurrencySystem;
}

const TrendChartCard: React.FC<TrendChartCardProps> = ({
  buckets,
  activeBucket,
  chartMode,
  onChangeMode,
  onSelectDay,
  system,
}) => {
  const theme = useTheme();

  return (
    <Section label="Trend" gap="xs">
      <DisclosureCard>
        <View style={styles.cardSection}>
          <ChipRadioGroup
            options={WEALTH_CHART_MODE_OPTIONS}
            value={chartMode}
            onChange={onChangeMode}
            accessibilityLabel="Chart mode"
            testIdPrefix="wealth-chart-mode"
          />

          {buckets.length === 0 ? (
            <EmptyState
              message="No currency activity in this period"
              showIcon={false}
            />
          ) : (
            <>
              {activeBucket !== null ? (
                <View
                  testID="wealth-chart-selected-summary"
                  style={[
                    styles.selectedReadout,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <ThemedText variant="headline">
                    {activeBucket.label}
                  </ThemedText>
                  <View style={styles.readoutValues}>
                    <ThemedText variant="caption" tabularNums>
                      {`Purse ${formatLedgerUnitsInPrimary(system, activeBucket.endPurseUnits)}`}
                    </ThemedText>
                    <ThemedText
                      variant="caption"
                      tabularNums
                      style={{
                        color:
                          activeBucket.earnedUnits > 0
                            ? theme.colors.success
                            : theme.colors.textMuted,
                      }}
                    >
                      {`Earned ${formatSignedDelta(system, activeBucket.earnedUnits, "positive")}`}
                    </ThemedText>
                    <ThemedText
                      variant="caption"
                      tabularNums
                      style={{
                        color:
                          activeBucket.spentUnits > 0
                            ? theme.colors.error
                            : theme.colors.textMuted,
                      }}
                    >
                      {`Spent ${formatSignedDelta(system, activeBucket.spentUnits, "negative")}`}
                    </ThemedText>
                  </View>
                </View>
              ) : null}

              {chartMode === "cashflow" ? (
                <View style={styles.legendRow}>
                  <View style={styles.legendItem}>
                    <View
                      accessible={false}
                      importantForAccessibility="no"
                      style={[
                        styles.legendDot,
                        { backgroundColor: theme.colors.success },
                      ]}
                    />
                    <ThemedText variant="caption">Earned</ThemedText>
                  </View>
                  <View style={styles.legendItem}>
                    <View
                      accessible={false}
                      importantForAccessibility="no"
                      style={[
                        styles.legendDot,
                        { backgroundColor: theme.colors.error },
                      ]}
                    />
                    <ThemedText variant="caption">Spent</ThemedText>
                  </View>
                </View>
              ) : null}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chartScrollContent}
                testID="wealth-chart-scroll"
              >
                <View style={styles.chartColumns}>
                  {buckets.map((bucket) => {
                    const isSelected = activeBucket?.dayKey === bucket.dayKey;
                    const purseLabel = formatLedgerUnitsInPrimary(
                      system,
                      bucket.endPurseUnits,
                    );
                    const earnedLabel = formatSignedDelta(
                      system,
                      bucket.earnedUnits,
                      "positive",
                    );
                    const spentLabel = formatSignedDelta(
                      system,
                      bucket.spentUnits,
                      "negative",
                    );

                    return (
                      <Pressable
                        key={bucket.dayKey}
                        onPress={() => onSelectDay(bucket.dayKey)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`${bucket.label}, Purse ${purseLabel}, Earned ${earnedLabel}, Spent ${spentLabel}`}
                        testID={`wealth-chart-bar-${bucket.dayKey}`}
                        style={({ pressed }) => [
                          styles.barColumn,
                          {
                            borderColor: isSelected
                              ? theme.colors.accent
                              : "transparent",
                            backgroundColor: isSelected
                              ? theme.colors.background
                              : "transparent",
                            opacity: pressed ? theme.opacity.pressed : 1,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.plotArea,
                            { borderBottomColor: theme.colors.border },
                          ]}
                        >
                          {chartMode === "purse" ? (
                            <View
                              style={[
                                styles.purseBar,
                                {
                                  height: barHeightFor(
                                    bucket.endPurseUnits,
                                    bucket.purseNormalized,
                                  ),
                                  backgroundColor: theme.colors.accent,
                                },
                              ]}
                            />
                          ) : (
                            <View style={styles.cashflowBarPair}>
                              <View
                                style={[
                                  styles.cashflowBar,
                                  {
                                    height: barHeightFor(
                                      bucket.earnedUnits,
                                      bucket.earnedNormalized,
                                    ),
                                    backgroundColor: theme.colors.success,
                                  },
                                ]}
                              />
                              <View
                                style={[
                                  styles.cashflowBar,
                                  {
                                    height: barHeightFor(
                                      bucket.spentUnits,
                                      bucket.spentNormalized,
                                    ),
                                    backgroundColor: theme.colors.error,
                                  },
                                ]}
                              />
                            </View>
                          )}
                        </View>
                        <ThemedText
                          variant="caption"
                          numberOfLines={1}
                          style={[
                            styles.axisLabel,
                            isSelected
                              ? {
                                  color: theme.colors.accent,
                                  fontWeight: "600",
                                }
                              : undefined,
                          ]}
                        >
                          {bucket.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </>
          )}
        </View>
      </DisclosureCard>
    </Section>
  );
};

interface SpendingCategoryRowProps {
  category: SpendingCategorySummary;
  system: CurrencySystem;
}

const SpendingCategoryRow: React.FC<SpendingCategoryRowProps> = ({
  category,
  system,
}) => {
  const theme = useTheme();
  const percent = Math.round(category.share * 100);
  const percentLabel =
    category.share > 0 && percent === 0 ? "<1%" : `${percent}%`;
  const amountLabel = formatLedgerUnitsInPrimary(system, category.spentUnits);
  const countLabel = formatCount(category.entryCount, "entry", "entries");

  return (
    <View
      testID={`wealth-category-${category.key}`}
      accessibilityLabel={`${category.label}, ${countLabel}, ${amountLabel}, ${percentLabel}`}
      style={styles.categoryRow}
    >
      <View style={styles.categoryHeader}>
        <View style={styles.categoryTitleGroup}>
          <ThemedText variant="body" style={styles.categoryLabel}>
            {category.label}
          </ThemedText>
          <ThemedText variant="caption">{countLabel}</ThemedText>
        </View>
        <View style={styles.categoryAmountGroup}>
          <ThemedText variant="headline" tabularNums>
            {amountLabel}
          </ThemedText>
          <ThemedText variant="caption" tabularNums>
            {percentLabel}
          </ThemedText>
        </View>
      </View>

      <View
        accessible={false}
        importantForAccessibility="no"
        style={[styles.categoryTrack, { backgroundColor: theme.colors.border }]}
      >
        <View
          style={[
            styles.categoryFill,
            {
              width: `${Math.max(2, percent)}%`,
              backgroundColor: theme.colors.accent,
            },
          ]}
        />
      </View>
    </View>
  );
};

const WealthHistoryContent: React.FC<{ character: SelectedCharacter }> = ({
  character,
}) => {
  const { shouldStack } = useLayout();
  const [range, setRange] = useState<WealthTimeRange>("30d");
  const [chartMode, setChartMode] = useState<WealthChartMode>("purse");
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const wealth = useCharacterWealthHistory(character.id);

  if (wealth.error !== undefined) {
    return (
      <Page title="Wealth history">
        <ScreenState kind="message" message="Failed to load wealth history" />
      </Page>
    );
  }

  if (!wealth.isReady) {
    return (
      <Page title="Wealth history">
        <ScreenState kind="loading" />
      </Page>
    );
  }

  const summary = computeWealthHistory({
    ledgerEntries: wealth.entries,
    currentPurseUnits: wealth.currentPurseUnits,
    currentGearUnits: wealth.currentGearUnits,
    tagsByItemId: wealth.tagsByItemId,
    range,
  });

  const activeBucket =
    summary.buckets.find((bucket) => bucket.dayKey === selectedDayKey) ??
    summary.buckets[summary.buckets.length - 1] ??
    null;

  return (
    <Page title="Wealth history">
      <PageScroll gap="lg" testID="wealth-history-scroll">
        <ChipRadioGroup
          options={WEALTH_TIME_RANGE_OPTIONS}
          value={range}
          onChange={setRange}
          accessibilityLabel="Time range"
          testIdPrefix="wealth-range"
        />

        <NetWorthCard
          summary={summary}
          system={wealth.system}
          shouldStack={shouldStack}
        />

        <TrendChartCard
          buckets={summary.buckets}
          activeBucket={activeBucket}
          chartMode={chartMode}
          onChangeMode={setChartMode}
          onSelectDay={setSelectedDayKey}
          system={wealth.system}
        />

        <Section label="Spending by category" gap="xs">
          <DisclosureCard divided>
            {summary.spendingCategories.length === 0 ? (
              <EmptyState
                message="No spending in this period"
                showIcon={false}
              />
            ) : (
              summary.spendingCategories.map((category) => (
                <SpendingCategoryRow
                  key={category.key}
                  category={category}
                  system={wealth.system}
                />
              ))
            )}
          </DisclosureCard>
        </Section>
      </PageScroll>
    </Page>
  );
};

const WealthHistory = () => {
  const { state } = useCharacterContext();

  if (state.status !== "characterSelected") {
    return null;
  }

  return (
    <WealthHistoryContent
      key={state.character.id}
      character={state.character}
    />
  );
};

const styles = StyleSheet.create({
  cardSection: {
    padding: spacing.md,
    gap: spacing.md,
  },
  metricBlock: {
    gap: spacing.xs,
  },
  metricRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  metricColumn: {
    flexDirection: "column",
    gap: spacing.sm,
  },
  metricCell: {
    minWidth: 0,
    gap: spacing.xs,
  },
  metricCellFlex: {
    flex: 1,
  },
  flowValue: {
    fontWeight: "600",
  },
  selectedReadout: {
    borderWidth: layout.hairline,
    borderRadius: radius.sm,
    borderCurve: "continuous",
    padding: spacing.sm,
    gap: spacing.xs,
  },
  readoutValues: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  legendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  legendDot: {
    width: LEGEND_DOT_SIZE,
    height: LEGEND_DOT_SIZE,
    borderRadius: radius.full,
  },
  chartScrollContent: {
    flexGrow: 1,
  },
  chartColumns: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  barColumn: {
    minWidth: BAR_COLUMN_MIN_WIDTH,
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    borderWidth: SELECTED_BORDER_WIDTH,
    borderRadius: radius.sm,
    borderCurve: "continuous",
  },
  plotArea: {
    height: CHART_BAR_HEIGHT,
    width: "100%",
    justifyContent: "flex-end",
    alignItems: "center",
    borderBottomWidth: layout.hairline,
  },
  purseBar: {
    width: PURSE_BAR_WIDTH,
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
  },
  cashflowBarPair: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.xs,
  },
  cashflowBar: {
    width: CASHFLOW_BAR_WIDTH,
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
  },
  axisLabel: {
    textAlign: "center",
  },
  categoryRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  categoryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  categoryTitleGroup: {
    flexShrink: 1,
    gap: spacing.xs,
  },
  categoryLabel: {
    fontWeight: "600",
  },
  categoryAmountGroup: {
    alignItems: "flex-end",
    gap: spacing.xs,
  },
  categoryTrack: {
    height: CATEGORY_BAR_HEIGHT,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  categoryFill: {
    height: "100%",
    borderRadius: radius.full,
  },
});

export default WealthHistory;
