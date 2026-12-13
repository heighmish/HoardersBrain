import { DisclosureCard } from "@/components/Basic/DisclosureSection";
import EmptyState from "@/components/Basic/EmptyState";
import { Page, PageScroll } from "@/components/Basic/Page";
import ScreenState from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import { layout, spacing } from "@/constants/theme";
import { useCharacterWealthHistory } from "@/hooks/useCharacterWealthHistory";
import {
  SelectedCharacter,
  useCharacterContext,
} from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import type { CurrencySystem } from "@/utils/currency";
import {
  computeNetWorthSeries,
  formatLedgerUnitsInPrimary,
  type NetWorthSeries,
} from "@/utils/wealthHistory";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

const PLOT_HEIGHT = 220; // Off-grid fixed height for the line chart plot area
const LINE_THICKNESS = 2.5; // Off-grid stroke thickness for chart segments
const POINT_DIAMETER = 6; // Off-grid data point dot diameter
const PLOT_INSET = 6; // Off-grid inset so edge dots never clip against plot bounds

interface NetWorthLineChartProps {
  series: NetWorthSeries;
  system: CurrencySystem;
}

const NetWorthLineChart: React.FC<NetWorthLineChartProps> = ({
  series,
  system,
}) => {
  const theme = useTheme();
  const [plotWidth, setPlotWidth] = useState(0);
  const { points, axisMaxUnits, ticks } = series;

  const innerWidth = Math.max(0, plotWidth - PLOT_INSET * 2);
  const innerHeight = PLOT_HEIGHT - PLOT_INSET * 2;
  const maxIndex = Math.max(1, points.length - 1);

  const coords =
    plotWidth > 0
      ? points.map((point, index) => {
          const x = PLOT_INSET + (index / maxIndex) * innerWidth;
          const ratio = axisMaxUnits > 0 ? point.units / axisMaxUnits : 0;
          const y = PLOT_INSET + (1 - Math.min(1, Math.max(0, ratio))) * innerHeight;
          return { key: point.key, x, y };
        })
      : [];

  const first = points[0];
  const last = points[points.length - 1];
  const middle =
    points.length >= 3 ? points[Math.floor(points.length / 2)] : undefined;

  const chartLabel =
    first !== undefined && last !== undefined
      ? `Net worth from ${first.label} (${formatLedgerUnitsInPrimary(system, first.units)}) to ${last.label} (${formatLedgerUnitsInPrimary(system, last.units)})`
      : "Net worth chart";

  return (
    <DisclosureCard>
      <View
        accessible
        accessibilityLabel={chartLabel}
        style={styles.cardBody}
        testID="wealth-history-chart"
      >
        <View style={styles.chartRow}>
          <View style={styles.yAxis}>
            {ticks.map((tick, index) => (
              <ThemedText
                key={`tick-${index}`}
                variant="caption"
                tabularNums
                numberOfLines={1}
                style={[styles.yTickLabel, { color: theme.colors.textMuted }]}
              >
                {formatLedgerUnitsInPrimary(system, tick)}
              </ThemedText>
            ))}
          </View>

          <View style={styles.plotColumn}>
            <View
              style={styles.plotArea}
              onLayout={(event) => {
                const next = Math.round(event.nativeEvent.layout.width);
                if (next !== plotWidth) {
                  setPlotWidth(next);
                }
              }}
            >
              <View style={styles.gridOverlay} pointerEvents="none">
                {ticks.map((_, index) => (
                  <View
                    key={`grid-${index}`}
                    style={[
                      styles.gridLine,
                      { backgroundColor: theme.colors.border },
                    ]}
                  />
                ))}
              </View>

              {coords.slice(0, -1).map((from, index) => {
                const to = coords[index + 1];
                if (to === undefined) return null;
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                const length = Math.hypot(dx, dy);
                if (length === 0) return null;
                const angle = Math.atan2(dy, dx);
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2;
                return (
                  <View
                    key={`seg-${from.key}-${to.key}`}
                    style={[
                      styles.segment,
                      {
                        left: midX - length / 2,
                        top: midY - LINE_THICKNESS / 2,
                        width: length,
                        backgroundColor: theme.colors.accent,
                        transform: [{ rotate: `${angle}rad` }],
                      },
                    ]}
                  />
                );
              })}

              {coords.map((point) => (
                <View
                  key={`dot-${point.key}`}
                  style={[
                    styles.dot,
                    {
                      left: point.x - POINT_DIAMETER / 2,
                      top: point.y - POINT_DIAMETER / 2,
                      backgroundColor: theme.colors.accent,
                    },
                  ]}
                />
              ))}
            </View>

            <View style={styles.xAxis}>
              <ThemedText
                variant="caption"
                style={{ color: theme.colors.textMuted }}
              >
                {first?.label ?? ""}
              </ThemedText>
              {middle !== undefined ? (
                <ThemedText
                  variant="caption"
                  style={{ color: theme.colors.textMuted }}
                >
                  {middle.label}
                </ThemedText>
              ) : null}
              <ThemedText
                variant="caption"
                style={{ color: theme.colors.textMuted }}
              >
                {last?.label ?? ""}
              </ThemedText>
            </View>
          </View>
        </View>
      </View>
    </DisclosureCard>
  );
};

const WealthHistoryBody = ({ character }: { character: SelectedCharacter }) => {
  const history = useCharacterWealthHistory(character.id);

  if (history.error !== undefined) {
    return <ScreenState kind="message" message="Failed to load net worth" />;
  }

  if (!history.isReady) {
    return <ScreenState kind="loading" />;
  }

  const series = computeNetWorthSeries({
    system: history.system,
    entries: history.entries,
    currentNetWorthUnits: history.currentNetWorthUnits,
  });

  if (series.points.length === 0) {
    return (
      <PageScroll>
        <EmptyState message="No net worth history yet" showIcon={false} />
      </PageScroll>
    );
  }

  return (
    <PageScroll>
      <NetWorthLineChart series={series} system={history.system} />
    </PageScroll>
  );
};

export default function WealthHistory() {
  const { state } = useCharacterContext();

  return (
    <Page title="Net Worth">
      {state.status === "characterSelected" ? (
        <WealthHistoryBody
          key={state.character.id}
          character={state.character}
        />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  cardBody: {
    padding: spacing.md,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: spacing.sm,
  },
  yAxis: {
    height: PLOT_HEIGHT,
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  yTickLabel: {
    textAlign: "right",
  },
  plotColumn: {
    flex: 1,
    gap: spacing.xs,
  },
  plotArea: {
    height: PLOT_HEIGHT,
    position: "relative",
  },
  gridOverlay: {
    ...StyleSheet.absoluteFill,
    paddingVertical: PLOT_INSET,
    justifyContent: "space-between",
  },
  gridLine: {
    height: layout.hairline,
    width: "100%",
  },
  segment: {
    position: "absolute",
    height: LINE_THICKNESS,
    borderRadius: LINE_THICKNESS / 2,
  },
  dot: {
    position: "absolute",
    width: POINT_DIAMETER,
    height: POINT_DIAMETER,
    borderRadius: POINT_DIAMETER / 2,
  },
  xAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
