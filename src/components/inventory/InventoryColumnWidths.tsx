import OverlineLabel from "@/components/Basic/OverlineLabel";
import ThemedText from "@/components/Basic/ThemedText";
import {
  INVENTORY_COLUMNS,
  INVENTORY_METRIC_MAX_WIDTH,
  INVENTORY_SORT_ARROW_SLOT,
  InventoryMetricColumnKey,
} from "@/constants/inventoryColumns";
import type { Item } from "@/db/schema";
import { getInventoryMetricCandidates } from "@/utils/inventoryColumnMetrics";
import React, { createContext, useContext, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

export type InventoryColumnWidths = Partial<
  Record<InventoryMetricColumnKey, number>
>;

const EMPTY_WIDTHS: InventoryColumnWidths = {};

const InventoryColumnWidthsContext =
  createContext<InventoryColumnWidths>(EMPTY_WIDTHS);

export const useInventoryColumnWidths = (): InventoryColumnWidths =>
  useContext(InventoryColumnWidthsContext);

const measurementKey = (
  column: InventoryMetricColumnKey,
  part: string,
  text: string,
): string => `${column}|${part}|${text}`;

interface InventoryColumnWidthProviderProps {
  items: readonly Item[];
  children: React.ReactNode;
}

/**
 * Measures the widest metric cell and header once, then supplies fixed widths
 * so header and row columns align. Outside this provider the context stays
 * empty and InventoryGridRow uses each column's fallback width.
 */
export const InventoryColumnWidthProvider: React.FC<
  InventoryColumnWidthProviderProps
> = ({ items, children }) => {
  const [measurements, setMeasurements] = useState<Record<string, number>>({});
  const candidates = useMemo(
    () => getInventoryMetricCandidates(items),
    [items],
  );

  const handleMeasure = (key: string, width: number) => {
    if (!Number.isFinite(width) || width <= 0) {
      return;
    }
    const value = Math.ceil(width);
    setMeasurements((previous) =>
      previous[key] === value ? previous : { ...previous, [key]: value },
    );
  };

  const measuredWidths = useMemo(() => {
    const next: InventoryColumnWidths = {};
    for (const column of INVENTORY_COLUMNS) {
      const key = column.key;
      if (key === "name") {
        continue;
      }

      const headerNormal =
        measurements[measurementKey(key, "header-normal", column.label)];
      const headerBold =
        measurements[measurementKey(key, "header-bold", column.label)];
      const cellWidths = candidates[key].map(
        (value) => measurements[measurementKey(key, "cell", value)],
      );

      if (
        headerNormal === undefined ||
        headerBold === undefined ||
        cellWidths.some((width) => width === undefined)
      ) {
        continue;
      }

      const cellWidth = cellWidths.reduce<number>(
        (widest, width) => Math.max(widest, width ?? 0),
        0,
      );
      const headerWidth = Math.max(headerNormal, headerBold);

      next[key] = Math.min(
        INVENTORY_METRIC_MAX_WIDTH,
        Math.ceil(Math.max(cellWidth, headerWidth + INVENTORY_SORT_ARROW_SLOT)),
      );
    }
    return next;
  }, [candidates, measurements]);

  // A column whose candidates changed (e.g. quick-use turns "20" into "18")
  // keeps its last settled width until the new strings report onLayout, so it
  // never flashes back to the fallback width for a frame.
  const [settledWidths, setSettledWidths] =
    useState<InventoryColumnWidths>(EMPTY_WIDTHS);
  const widths = useMemo(
    () => ({ ...settledWidths, ...measuredWidths }),
    [settledWidths, measuredWidths],
  );
  const hasUnsettledWidth = (
    Object.keys(measuredWidths) as InventoryMetricColumnKey[]
  ).some((key) => settledWidths[key] !== measuredWidths[key]);
  if (hasUnsettledWidth) {
    setSettledWidths(widths);
  }

  return (
    <InventoryColumnWidthsContext.Provider value={widths}>
      {children}
      <View
        accessibilityElementsHidden
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.measuringLayer}
      >
        {INVENTORY_COLUMNS.map((column) => {
          const key = column.key;
          if (key === "name") {
            return null;
          }

          return (
            <React.Fragment key={key}>
              <OverlineLabel
                bold={false}
                numberOfLines={1}
                style={styles.measureText}
                onLayout={(event) =>
                  handleMeasure(
                    measurementKey(key, "header-normal", column.label),
                    event.nativeEvent.layout.width,
                  )
                }
              >
                {column.label}
              </OverlineLabel>
              <OverlineLabel
                bold
                numberOfLines={1}
                style={styles.measureText}
                onLayout={(event) =>
                  handleMeasure(
                    measurementKey(key, "header-bold", column.label),
                    event.nativeEvent.layout.width,
                  )
                }
              >
                {column.label}
              </OverlineLabel>
              {candidates[key].map((value) => (
                <ThemedText
                  key={`${key}-cell-${value}`}
                  variant="subhead"
                  tabularNums
                  numberOfLines={1}
                  style={styles.measureText}
                  onLayout={(event) =>
                    handleMeasure(
                      measurementKey(key, "cell", value),
                      event.nativeEvent.layout.width,
                    )
                  }
                >
                  {value}
                </ThemedText>
              ))}
            </React.Fragment>
          );
        })}
      </View>
    </InventoryColumnWidthsContext.Provider>
  );
};

const styles = StyleSheet.create({
  measuringLayer: {
    position: "absolute",
    left: 0,
    top: 0,
    opacity: 0,
  },
  measureText: {
    alignSelf: "flex-start",
  },
});
